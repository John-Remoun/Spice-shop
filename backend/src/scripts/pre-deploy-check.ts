/**
 * Pre-deploy safety check — run this ONCE before deploying to production.
 * Checks for duplicate receiptNumbers and fixes them so the unique index
 * can be created safely.
 *
 * Usage:
 *   npx ts-node src/scripts/pre-deploy-check.ts
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import dns from 'node:dns';

dns.setDefaultResultOrder('ipv4first');

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('❌  MONGODB_URI is not set.');
    process.exit(1);
  }

  console.log('🔌  Connecting to MongoDB…');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log(`✅  Connected → ${mongoose.connection.name}\n`);

  const db = mongoose.connection.db!;
  const salesCol = db.collection('sales');

  // ── 1. Find duplicate receiptNumbers ──────────────────────────────────
  console.log('🔍  Checking for duplicate receiptNumbers…');
  const duplicates = await salesCol
    .aggregate([
      { $group: { _id: '$receiptNumber', count: { $sum: 1 }, ids: { $push: '$_id' } } },
      { $match: { count: { $gt: 1 } } },
      { $sort: { _id: 1 } },
    ])
    .toArray();

  if (duplicates.length === 0) {
    console.log('✅  No duplicate receiptNumbers found — safe to deploy.\n');
  } else {
    console.log(`⚠️  Found ${duplicates.length} duplicate receiptNumber(s):\n`);
    for (const dup of duplicates) {
      console.log(`   receiptNumber: "${dup._id}"  (${dup.count} copies)`);
      // Keep the first document, append "-DUP-<n>" to the rest
      const [, ...extras] = dup.ids as mongoose.Types.ObjectId[];
      for (let i = 0; i < extras.length; i++) {
        const newNum = `${dup._id}-DUP-${i + 1}`;
        await salesCol.updateOne({ _id: extras[i] }, { $set: { receiptNumber: newNum } });
        console.log(`     ↳ _id ${extras[i]} → receiptNumber set to "${newNum}"`);
      }
    }
    console.log('\n✅  Duplicates fixed — safe to deploy.\n');
  }

  // ── 2. Check CORS_ORIGIN is set ───────────────────────────────────────
  console.log('🔍  Checking environment variables…');
  const checks: { key: string; required: boolean }[] = [
    { key: 'CORS_ORIGIN', required: true },
    { key: 'JWT_ACCESS_SECRET', required: true },
    { key: 'JWT_REFRESH_SECRET', required: true },
    { key: 'BREVO_API_KEY', required: false },
    { key: 'EMAIL_USER', required: false },
    { key: 'REPORT_EXCLUDED_EMAILS', required: false },
    { key: 'VAPID_PUBLIC_KEY', required: false },
    { key: 'VAPID_PRIVATE_KEY', required: false },
  ];

  let hasErrors = false;
  for (const { key, required } of checks) {
    const val = process.env[key];
    if (!val) {
      const icon = required ? '❌' : '⚠️ ';
      console.log(`   ${icon}  ${key} — not set${required ? ' (REQUIRED)' : ' (optional)'}`);
      if (required) hasErrors = true;
    } else {
      const display = key.includes('SECRET') || key.includes('KEY') || key.includes('PASS')
        ? val.substring(0, 6) + '…'
        : val;
      console.log(`   ✅  ${key} = ${display}`);
    }
  }

  await mongoose.disconnect();
  console.log('\n🔌  Disconnected.\n');

  if (hasErrors) {
    console.error('❌  Fix the required variables above before deploying.');
    process.exit(1);
  } else {
    console.log('🚀  All checks passed — ready to deploy!');
  }
}

run().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});

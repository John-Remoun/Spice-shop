import 'dotenv/config';
import argon2 from 'argon2';
import { connectDB } from '../config/db';
import User from '../models/User';
import mongoose from 'mongoose';

async function run() {
  await connectDB();
  const newPassword = process.env.SEED_ADMIN_PASSWORD || '0000';
  const hash = await argon2.hash(newPassword);
  const result = await User.updateOne(
    { email: process.env.SEED_ADMIN_EMAIL || 'admin@example.com' },
    { $set: { passwordHash: hash } }
  );
  console.log(`[reset] updated ${result.modifiedCount} user(s) → password is now: ${newPassword}`);
  await mongoose.disconnect();
}

run().catch((e) => { console.error(e); process.exit(1); });

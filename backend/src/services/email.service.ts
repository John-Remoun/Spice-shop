import { BrevoClient } from '@getbrevo/brevo';
import User, { IUser } from '../models/User';
import Setting from '../models/Setting';
import Sale, { ISale } from '../models/Sale';
import ProductionBatch, { IProductionBatch } from '../models/ProductionBatch';
import Expense, { IExpense } from '../models/Expense';
import { generateReportHtml } from '../utils/dailyReportTemplate';
import { getMonthRange } from '../utils/dateUtils';

/**
 * Core function to send transactional emails via Brevo HTTP API (Port 443).
 * Sender: name: 'Spice Shop', email: process.env.EMAIL_USER || 'pssystem74@gmail.com'
 */
export async function sendEmail(recipients: string[], subject: string, htmlContent: string) {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (process.env.EMAIL_USER || '').trim();

  if (!apiKey) {
    throw new Error('مفتاح BREVO_API_KEY غير معرف في متغيرات البيئة (Environment Variables) على Render');
  }

  if (!senderEmail) {
    throw new Error('بريد المرسل EMAIL_USER غير معرف في متغيرات البيئة على Render');
  }

  const validRecipients = recipients.filter((e) => e && e.trim() && e.includes('@'));
  if (validRecipients.length === 0) {
    throw new Error('لم يتم العثور على أي بريد إلكتروني صالح للمستلمين');
  }

  try {
    const client = new BrevoClient({ apiKey });

    console.log(`[Brevo HTTP API] Dispatching email to ${validRecipients.length} recipient(s):`, validRecipients);
    
    const response = await client.transactionalEmails.sendTransacEmail({
      sender: {
        name: 'Spice Shop',
        email: senderEmail,
      },
      to: validRecipients.map((email) => ({ email: email.trim() })),
      subject,
      htmlContent,
    });

    console.log(`[Brevo HTTP API] ✅ Email successfully delivered via Brevo API!`);
    return response;
  } catch (sdkError: any) {
    console.warn(`[Brevo API] BrevoClient failed (${sdkError.message}), attempting direct HTTP POST fallback...`);
    
    // Direct Brevo HTTP API POST over Port 443
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Spice Shop', email: senderEmail },
        to: validRecipients.map((email) => ({ email: email.trim() })),
        subject,
        htmlContent,
      }),
    });

    const data: any = await res.json();
    if (res.ok) {
      console.log(`[Brevo HTTP API] ✅ Email successfully delivered! MessageId: ${data?.messageId}`);
      return data;
    }

    throw new Error(`فشل إرسال البريد الإلكتروني عبر Brevo API: ${data?.message || JSON.stringify(data)}`);
  }
}

/**
 * Sends OTP 6-digit verification code to the target user's email address via Brevo HTTP API.
 */
export async function sendOtpEmail(toEmail: string, otpCode: string) {
  if (!toEmail) return;
  console.log(`[OTP Email] Dispatching OTP to: ${toEmail.substring(0, 3)}***`);
  await sendEmail(
    [toEmail],
    'كود التحقق الخاص بك — محل العطور',
    `
      <div style="font-family: Arial, sans-serif; direction: rtl; text-align: right; padding: 25px; background-color: #f9f9f9; border-radius: 12px; border: 1px solid #e5e7eb;">
        <h2 style="color: #15803d; margin-top: 0;">كود التحقق لإعادة تعيين كلمة السر (OTP)</h2>
        <p style="font-size: 15px; color: #374151;">لقد طلبت إعادة تعيين كلمة السر الخاصة بحسابك. كود التحقق الخاص بك هو:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #15803d; background: #e6f4ea; padding: 18px; text-align: center; border-radius: 10px; margin: 20px 0; border: 1px solid #a7f3d0;">
          ${otpCode}
        </div>
        <p style="font-size: 13px; color: #6b7280;">هذا الكود صالح لمدة 10 دقائق. إذا لم تطلب هذا الكود، يرجى تجاهل هذه الرسالة.</p>
      </div>
    `
  );
}

/**
 * Fetches all registered user email addresses ONLY from MongoDB database.
 * Explicitly excludes system/admin emails specified by user: e2989633@gmail.com and pssystem74@gmail.com
 */
export async function getRecipientEmails(): Promise<string[]> {
  const EXCLUDED_EMAILS = (process.env.REPORT_EXCLUDED_EMAILS || '')
    .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

  const allUsers: IUser[] = await User.find({
    email: { $exists: true, $ne: '' },
  });

  const recipientList: string[] = [];

  for (const u of allUsers) {
    if (u.email && u.email.trim() && u.email.includes('@')) {
      const emailLower = u.email.trim().toLowerCase();
      if (!EXCLUDED_EMAILS.includes(emailLower)) {
        recipientList.push(emailLower);
      }
    }
  }

  const recipients = Array.from(new Set(recipientList));
  console.log(`[Report Recipient List] ${recipients.length} registered user email(s) found in MongoDB (after exclusions):`, recipients);
  return recipients;
}

/**
 * Generates and dispatches Daily Report email to ALL registered users in MongoDB via Brevo HTTP API.
 */
export async function sendDailyReportEmail(targetDate: Date = new Date()) {
  const dYear = targetDate.getFullYear();
  const dMonth = targetDate.getMonth() + 1;
  const dDay = targetDate.getDate();
  const monthStr = dMonth < 10 ? `0${dMonth}` : `${dMonth}`;
  const dayStr = dDay < 10 ? `0${dDay}` : `${dDay}`;
  const dateStr = `${dYear}-${monthStr}-${dayStr}`;

  const startOfDay = new Date(dYear, dMonth - 1, dDay, 0, 0, 0, 0);
  const endOfDay = new Date(dYear, dMonth - 1, dDay, 23, 59, 59, 999);

  const setting = await Setting.findOne();
  const storeName = setting?.storeName || 'Spice shop';

  // Sales created today OR receiving a payment today
  const sales: ISale[] = await Sale.find({
    $or: [
      { createdAt: { $gte: startOfDay, $lte: endOfDay } },
      { payments: { $elemMatch: { paidAt: { $gte: startOfDay, $lte: endOfDay } } } },
    ],
  }).sort({ createdAt: 1 });

  let totalInvoicedRevenue = 0;
  let totalPaidRevenue = 0;
  let totalRemainingDebt = 0;
  let totalInvoicedGrossMargin = 0;
  let totalRealizedGrossMargin = 0;

  const invoices = sales.map((s) => {
    const total = s.total || 0;
    const grossMargin = s.grossMargin || 0;
    const marginRatio = total > 0 ? grossMargin / total : 0;

    // Payments received TODAY for this sale
    const paymentsToday = (s.payments || []).filter((p) => {
      const pDate = new Date(p.paidAt);
      return pDate >= startOfDay && pDate <= endOfDay;
    });
    const paidToday = paymentsToday.reduce((sum, p) => sum + (p.amount || 0), 0);

    // Cumulative payments made ON or BEFORE this day
    const paymentsUpToToday = (s.payments || []).filter((p) => {
      const pDate = new Date(p.paidAt);
      return pDate <= endOfDay;
    });
    const paidUpToToday = paymentsUpToToday.reduce((sum, p) => sum + (p.amount || 0), 0);
    const remainingOnDay = Math.max(0, total - paidUpToToday);

    const realizedToday = paidToday * marginRatio;
    totalPaidRevenue += paidToday;
    totalRealizedGrossMargin += realizedToday;

    const createdToday = new Date(s.createdAt) >= startOfDay && new Date(s.createdAt) <= endOfDay;
    const hadPaymentToday = paidToday > 0;

    if (createdToday) {
      totalInvoicedRevenue += total;
      totalInvoicedGrossMargin += grossMargin;
    }

    if (createdToday || hadPaymentToday) {
      if (remainingOnDay > 0) {
        totalRemainingDebt += remainingOnDay;
      }
    }

    let paymentStatusOnDay: 'PAID' | 'UNPAID' | 'PARTIAL' = 'UNPAID';
    if (remainingOnDay <= 0 && paidUpToToday > 0) {
      paymentStatusOnDay = 'PAID';
    } else if (paidUpToToday > 0 && remainingOnDay > 0) {
      paymentStatusOnDay = 'PARTIAL';
    } else {
      paymentStatusOnDay = 'UNPAID';
    }

    return {
      receiptNumber: s.receiptNumber,
      total,
      paidAmount: paidToday,
      remainingAmount: remainingOnDay,
      paymentStatus: paymentStatusOnDay,
      customerName: s.customerName || 'عميل نقدي',
      customerPhone: s.customerPhone || 'غير متوفر',
      soldAt: s.createdAt,
    };
  });

  const batches: IProductionBatch[] = await ProductionBatch.find({
    createdAt: { $gte: startOfDay, $lte: endOfDay },
  });

  let totalQuantityProduced = 0;
  for (const b of batches) {
    totalQuantityProduced += b.quantityProduced || 0;
  }

  // Daily report does NOT deduct fixed expenses (expenses belong to the whole month)
  const totalRealizedProfit = totalRealizedGrossMargin;
  const totalInvoicedProfit = totalInvoicedGrossMargin;

  const recipients = await getRecipientEmails();
  if (recipients.length === 0) {
    return { success: false, message: 'لم يتم العثور على أي بريد إلكتروني للمستخدمين لإرسال التقرير', recipients: [] };
  }

  const html = generateReportHtml({
    storeName,
    periodTitle: `التقرير اليومي (${dateStr})`,
    salesTableTitle: 'تفاصيل عمليات البيع والتحصيل اليومية',
    dateStr,
    totalPaidRevenue,
    totalInvoicedRevenue,
    totalRemainingDebt,
    totalRealizedProfit,
    totalInvoicedProfit,
    totalExpenses: 0,
    totalSalesCount: sales.filter((s) => new Date(s.createdAt) >= startOfDay && new Date(s.createdAt) <= endOfDay).length,
    totalProductionBatches: batches.length,
    totalQuantityProduced,
    invoices,
    expenses: [],
    currencySymbol: 'ج.م',
  });

  try {
    await sendEmail(
      recipients,
      `التقرير اليومي - ${storeName} (${dateStr})`,
      html
    );
    console.log(`[Daily Report] Sent successfully via Brevo HTTP API to all registered users: ${recipients.join(', ')}`);
    return { success: true, recipients };
  } catch (error: any) {
    console.error('[Daily Report] Error sending email via Brevo API:', error.message || error);
    return { success: false, error: error.message || String(error), recipients };
  }
}

/**
 * Generates Monthly Report data and compiled HTML template.
 */
export async function getMonthlyReportData(year: number, month: number) {
  const { startOfMonth, endOfMonth, daysInMonth } = getMonthRange(year, month);

  const monthStr = month < 10 ? `0${month}` : `${month}`;
  const periodLabel = `شهـر ${monthStr}/${year}`;

  const setting = await Setting.findOne();
  const storeName = setting?.storeName || 'Spice shop';

  // Sales created in this month OR receiving payments in this month
  const sales: ISale[] = await Sale.find({
    $or: [
      { createdAt: { $gte: startOfMonth, $lte: endOfMonth } },
      { payments: { $elemMatch: { paidAt: { $gte: startOfMonth, $lte: endOfMonth } } } },
    ],
  }).sort({ createdAt: 1 });

  let totalInvoicedRevenue = 0;
  let totalPaidRevenue = 0;
  let paidFromMonthInvoices = 0;
  let paidFromEarlierInvoices = 0;
  let totalInvoicedGrossMargin = 0;
  let totalRealizedGrossMargin = 0;

  // Cumulative cash received on/before month end; legacy sales have no payments array, only paidAmount.
  const paidUpTo = (s: ISale) =>
    (s.payments || []).length > 0
      ? s.payments.filter((p) => new Date(p.paidAt) <= endOfMonth).reduce((sum, p) => sum + (p.amount || 0), 0)
      : s.paidAmount || 0;

  // Debt is measured over ALL invoices issued up to month end, so old unpaid invoices are never dropped from view.
  const allSales: ISale[] = await Sale.find({ createdAt: { $lte: endOfMonth } });
  let debtFromMonthInvoices = 0;
  let debtFromEarlierInvoices = 0;
  let totalUnrealizedGrossMargin = 0;
  for (const s of allSales) {
    const total = s.total || 0;
    const remaining = Math.max(0, total - paidUpTo(s));
    if (remaining <= 0) continue;
    if (new Date(s.createdAt) >= startOfMonth) debtFromMonthInvoices += remaining;
    else debtFromEarlierInvoices += remaining;
    totalUnrealizedGrossMargin += total > 0 ? remaining * ((s.grossMargin || 0) / total) : 0;
  }
  const totalRemainingDebt = debtFromMonthInvoices + debtFromEarlierInvoices;

  const invoices = sales.map((s) => {
    const total = s.total || 0;
    const grossMargin = s.grossMargin || 0;
    const marginRatio = total > 0 ? grossMargin / total : 0;

    const payments = s.payments || [];
    let paidInMonth = 0;
    if (payments.length > 0) {
      paidInMonth = payments
        .filter((p) => {
          const pDate = new Date(p.paidAt);
          return pDate >= startOfMonth && pDate <= endOfMonth;
        })
        .reduce((sum, p) => sum + (p.amount || 0), 0);
    } else if (new Date(s.createdAt) >= startOfMonth && new Date(s.createdAt) <= endOfMonth) {
      paidInMonth = s.paidAmount || 0;
    }

    const paidUpToMonth = paidUpTo(s);
    const remainingAsOfMonth = Math.max(0, total - paidUpToMonth);

    const realizedInMonth = paidInMonth * marginRatio;
    totalPaidRevenue += paidInMonth;
    totalRealizedGrossMargin += realizedInMonth;

    const createdInMonth = new Date(s.createdAt) >= startOfMonth && new Date(s.createdAt) <= endOfMonth;
    if (createdInMonth) {
      totalInvoicedRevenue += total;
      totalInvoicedGrossMargin += grossMargin;
      paidFromMonthInvoices += paidInMonth;
    } else {
      paidFromEarlierInvoices += paidInMonth;
    }

    let paymentStatusInMonth: 'PAID' | 'UNPAID' | 'PARTIAL' = 'UNPAID';
    if (remainingAsOfMonth <= 0 && paidUpToMonth > 0) {
      paymentStatusInMonth = 'PAID';
    } else if (paidUpToMonth > 0 && remainingAsOfMonth > 0) {
      paymentStatusInMonth = 'PARTIAL';
    } else {
      paymentStatusInMonth = 'UNPAID';
    }

    return {
      receiptNumber: s.receiptNumber,
      total,
      paidAmount: paidInMonth,
      remainingAmount: remainingAsOfMonth,
      paymentStatus: paymentStatusInMonth,
      customerName: s.customerName || 'عميل نقدي',
      customerPhone: s.customerPhone || 'غير متوفر',
      soldAt: s.createdAt,
    };
  });

  const batches: IProductionBatch[] = await ProductionBatch.find({
    createdAt: { $gte: startOfMonth, $lte: endOfMonth },
  });

  let totalQuantityProduced = 0;
  for (const b of batches) {
    totalQuantityProduced += b.quantityProduced || 0;
  }

  const expenses: IExpense[] = await Expense.find({ year, month }).sort({ createdAt: 1 });
  let totalExpenses = 0;
  const formattedExpenses = expenses.map((e) => {
    totalExpenses += e.amount || 0;
    return {
      description: e.description || 'مصروف ثابت',
      amount: e.amount || 0,
      date: e.date || periodLabel,
    };
  });

  const roundedRealizedGrossMargin = Math.round(totalRealizedGrossMargin * 100) / 100;
  const roundedUnrealizedGrossMargin = Math.round(totalUnrealizedGrossMargin * 100) / 100;
  const totalRealizedProfit = Math.round((totalRealizedGrossMargin - totalExpenses) * 100) / 100;
  const totalInvoicedProfit = Math.round((totalInvoicedGrossMargin - totalExpenses) * 100) / 100;

  const breakdown = {
    paidFromMonthInvoices,
    paidFromEarlierInvoices,
    debtFromMonthInvoices,
    debtFromEarlierInvoices,
  };

  const html = generateReportHtml({
    storeName,
    periodTitle: `التقرير الشهري الشامل - ${periodLabel}`,
    salesTableTitle: 'تفاصيل عمليات البيع الشهرية',
    dateStr: `${periodLabel} (1 - ${daysInMonth})`,
    ...breakdown,
    totalPaidRevenue,
    totalInvoicedRevenue,
    totalRemainingDebt,
    totalRealizedGrossMargin: roundedRealizedGrossMargin,
    totalUnrealizedGrossMargin: roundedUnrealizedGrossMargin,
    totalRealizedProfit,
    totalInvoicedProfit,
    totalExpenses,
    totalSalesCount: sales.length,
    totalProductionBatches: batches.length,
    totalQuantityProduced,
    invoices,
    expenses: formattedExpenses,
    currencySymbol: 'ج.م',
  });

  return {
    storeName,
    periodLabel,
    dateStr: `${periodLabel} (1 - ${daysInMonth})`,
    ...breakdown,
    totalPaidRevenue,
    totalInvoicedRevenue,
    totalRemainingDebt,
    totalRealizedGrossMargin: roundedRealizedGrossMargin,
    totalUnrealizedGrossMargin: roundedUnrealizedGrossMargin,
    totalRealizedProfit,
    totalInvoicedProfit,
    totalExpenses,
    totalSalesCount: sales.length,
    totalProductionBatches: batches.length,
    totalQuantityProduced,
    invoices,
    expenses: formattedExpenses,
    currencySymbol: 'ج.م',
    html,
  };
}

/**
 * Generates and dispatches Monthly Report email to ALL registered users in MongoDB via Brevo HTTP API.
 */
export async function sendMonthlyReportEmail(year: number, month: number) {
  const reportData = await getMonthlyReportData(year, month);
  const recipients = await getRecipientEmails();
  if (recipients.length === 0) {
    return { success: false, message: 'لم يتم العثور على أي بريد إلكتروني للمستخدمين لإرسال التقرير', recipients: [] };
  }

  try {
    await sendEmail(
      recipients,
      `التقرير الشهري الشامل - ${reportData.storeName} (${reportData.periodLabel})`,
      reportData.html
    );
    console.log(`[Monthly Report] Sent successfully via Brevo HTTP API to all registered users: ${recipients.join(', ')}`);
    return { success: true, recipients };
  } catch (error: any) {
    console.error('[Monthly Report] Error sending email via Brevo API:', error.message || error);
    return { success: false, error: error.message || String(error), recipients };
  }
}

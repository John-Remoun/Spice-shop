import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Mail,
  Trash2,
  TrendingUp,
  DollarSign,
  Package,
  ShoppingCart,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  Coins,
  Receipt,
  Send,
  Eye,
  Clock,
  Factory,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { InfoTip } from '@/components/common/InfoTip';

const fmt = (n: number | undefined) =>
  Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface DailySnapshotSummary {
  date: string;
  totalRevenue: number;
  totalPaidRevenue?: number;
  totalInvoicedRevenue?: number;
  totalRemainingDebt?: number;
  totalProfit: number;
  totalSalesCount: number;
  totalProductionBatches: number;
}

interface InvoiceBreakdown {
  saleId: string;
  receiptNumber: string;
  total: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentStatus?: 'PAID' | 'UNPAID' | 'PARTIAL';
  grossMargin: number;
  customerName: string;
  customerPhone: string;
  soldAt: string;
  items: Array<{
    productName: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
    totalPrice: number;
  }>;
}

interface ExpenseItem {
  _id: string;
  description: string;
  amount: number;
  date: string;
}

interface DayDetailData {
  date: string;
  totalRevenue: number;         // Primary (totalPaidRevenue)
  totalPaidRevenue?: number;
  totalInvoicedRevenue?: number;
  totalRemainingDebt?: number;
  totalProfit: number;
  totalExpenses: number;
  totalSalesCount: number;
  totalProductionBatches: number;
  totalQuantityProduced: number;
  invoicesBreakdown: InvoiceBreakdown[];
  expenses: ExpenseItem[];
}

export const CalendarWidget: React.FC = () => {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const isAr = i18n.language === 'ar';

  const [currentDate, setCurrentDate] = useState(new Date());
  const [snapshots, setSnapshots] = useState<DailySnapshotSummary[]>([]);
  const [loading, setLoading] = useState(false);

  // Fixed Expenses State
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [addingExpense, setAddingExpense] = useState(false);

  // Selected Day Modal
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayDetail, setDayDetail] = useState<DayDetailData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);

  // Send Report State
  const [sendingReport, setSendingReport] = useState(false);
  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Clear Logs Modal
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');

  // Monthly Report Preview Modal
  const [showMonthlyModal, setShowMonthlyModal] = useState(false);
  const [monthlyPreview, setMonthlyPreview] = useState<any>(null);
  const [loadingMonthlyPreview, setLoadingMonthlyPreview] = useState(false);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1;

  // Only the latest request may write state, so quickly flipping months can't show a stale month.
  const monthReq = useRef(0);
  const fetchMonthData = async () => {
    const reqId = ++monthReq.current;
    setLoading(true);
    try {
      const [snapshotsRes, expensesRes] = await Promise.all([
        apiClient.get(`/reports/calendar-snapshots?year=${year}&month=${month}`),
        apiClient.get(`/expenses?year=${year}&month=${month}`),
      ]);
      if (reqId !== monthReq.current) return;
      setSnapshots(snapshotsRes.data || []);
      setExpenses(expensesRes.data || []);
    } catch (err) {
      if (reqId !== monthReq.current) return;
      console.error('Failed to fetch month calendar data:', err);
      setAlertMsg({ type: 'error', text: 'تعذر تحميل بيانات الشهر، حاول مرة أخرى' });
    } finally {
      if (reqId === monthReq.current) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMonthData();
  }, [year, month]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setSelectedDate(null);
      setDayDetail(null);
      setShowClearModal(false);
      setShowMonthlyModal(false);
      setMonthlyPreview(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseDesc.trim() || !expenseAmount || Number(expenseAmount) <= 0) return;

    setAddingExpense(true);
    try {
      // Record under today when viewing the current month, otherwise on the 1st of the viewed month,
      // so the new expense always shows up in the month the user is looking at.
      const todayDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
      const viewedPrefix = `${year}-${String(month).padStart(2, '0')}`;
      await apiClient.post('/expenses', {
        description: expenseDesc.trim(),
        amount: Number(expenseAmount),
        date: todayDateStr.startsWith(viewedPrefix) ? todayDateStr : `${viewedPrefix}-01`,
      });

      setExpenseDesc('');
      setExpenseAmount('');
      fetchMonthData();
      setAlertMsg({ type: 'success', text: t('reports.expensesAdded') });
    } catch (err: any) {
      console.error('Failed to add expense:', err);
      setAlertMsg({ type: 'error', text: err.response?.data?.message || t('reports.expensesAddFailed') });
    } finally {
      setAddingExpense(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await apiClient.delete(`/expenses/${id}`);
      fetchMonthData();
      setAlertMsg({ type: 'success', text: t('reports.expensesDeleted') });
    } catch (err) {
      console.error('Failed to delete expense:', err);
      setAlertMsg({ type: 'error', text: t('reports.expensesDeleteFailed') });
    }
  };

  const handleDateClick = async (dateStr: string) => {
    setSelectedDate(dateStr);
    setDayDetail(null);
    setExpandedSaleId(null);
    setLoadingDetail(true);
    try {
      const res = await apiClient.get(`/reports/daily-snapshot/${dateStr}`);
      setDayDetail(res.data);
    } catch (err) {
      console.error('Failed to fetch day detail:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleOpenMonthlyModal = async () => {
    setShowMonthlyModal(true);
    setLoadingMonthlyPreview(true);
    try {
      const res = await apiClient.get(`/reports/monthly-report-preview?year=${year}&month=${month}`);
      setMonthlyPreview(res.data);
    } catch (err: any) {
      console.error('Failed to fetch monthly report preview:', err);
      setAlertMsg({ type: 'error', text: 'فشل تحميل معاينة تقرير الشهر' });
    } finally {
      setLoadingMonthlyPreview(false);
    }
  };

  const handleSendMonthlyReport = async () => {
    setSendingReport(true);
    setAlertMsg(null);
    try {
      const res = await apiClient.post('/reports/send-monthly-report', { year, month });
      setAlertMsg({
        type: 'success',
        text: res.data.message || t('reports.monthReportSent'),
      });
      setShowMonthlyModal(false);
    } catch (err: any) {
      console.error('Send monthly report error:', err);
      const msg = err.response?.data?.message || t('reports.monthReportFailed');
      setAlertMsg({ type: 'error', text: msg });
    } finally {
      setSendingReport(false);
    }
  };

  const handleSendDailyReport = async (dateStr: string) => {
    setSendingReport(true);
    setAlertMsg(null);
    try {
      const res = await apiClient.post('/reports/send-daily-report', { date: dateStr });
      setAlertMsg({
        type: 'success',
        text: res.data.message || `${t('reports.dailyReportSent')} (${dateStr})`,
      });
    } catch (err: any) {
      console.error('Send daily report error:', err);
      const msg = err.response?.data?.message || t('reports.dailyReportFailed');
      setAlertMsg({ type: 'error', text: msg });
    } finally {
      setSendingReport(false);
    }
  };

  const handleClearMonthRecords = async () => {
    setClearingLogs(true);
    try {
      const res = await apiClient.delete('/reports/clear-month-records', {
        data: { year, month },
      });
      setAlertMsg({ type: 'success', text: res.data.message || t('reports.monthRecordsCleared') });
      setShowClearModal(false);
      setClearConfirmText('');
      fetchMonthData();
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['production-batches'] });
    } catch (err) {
      console.error('Clear month records error:', err);
      setAlertMsg({ type: 'error', text: t('reports.monthRecordsClearFailed') });
    } finally {
      setClearingLogs(false);
    }
  };

  const prevMonth = () => setCurrentDate(new Date(year, currentDate.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, currentDate.getMonth() + 1, 1));
  const today = () => setCurrentDate(new Date());

  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay();

  const daysMap = new Map<string, DailySnapshotSummary>();
  snapshots.forEach((s) => daysMap.set(s.date, s));

  const monthNamesAr = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  const monthNamesEn = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const currentMonthName = isAr ? monthNamesAr[month - 1] : monthNamesEn[month - 1];

  const daysHeader = isAr
    ? ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const totalMonthExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);

  return (
    <div className="space-y-4">
      {/* Alert Banner */}
      {alertMsg && (
        <div
          className={`p-3.5 rounded-xl flex items-center justify-between text-xs transition-all ${
            alertMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-[#E8E1CE]'
              : 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {alertMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span className="font-semibold">{alertMsg.text}</span>
          </div>
          <button onClick={() => setAlertMsg(null)} className="p-0.5 hover:bg-black/5 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Fixed Expenses Widget */}
      <div className="bg-[#FCFAF5]/90 dark:bg-[#1C241F]/95 backdrop-blur-md rounded-2xl p-4 md:p-5 shadow-sm border border-[#E3DCB9] dark:border-[#2D3830] space-y-3">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#263A2A] pb-2.5">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <Coins className="w-4 h-4" />
            <h3 className="text-xs font-extrabold text-gray-900 dark:text-[#F5EFE0]">
              {t('reports.fixedExpensesTitle')} {currentMonthName} {year}
            </h3>
          </div>
          <span className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 rounded-lg border border-rose-200/60 dark:border-rose-900/30">
            {t('reports.totalExpenses')} {totalMonthExpenses.toLocaleString()} {t('common.currency')}
          </span>
        </div>

        {/* Input Form */}
        <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            placeholder={t('reports.expenseReasonPlaceholder')}
            value={expenseDesc}
            onChange={(e) => setExpenseDesc(e.target.value)}
            className="sm:col-span-7 px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-[#263A2A] bg-white dark:bg-[#17241C] text-gray-900 dark:text-[#F5EFE0] focus:ring-1 focus:ring-emerald-500 outline-none"
          />
          <input
            type="number"
            step="any"
            placeholder={t('reports.expenseAmountPlaceholder')}
            value={expenseAmount}
            onChange={(e) => setExpenseAmount(e.target.value)}
            className="sm:col-span-3 px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-[#263A2A] bg-white dark:bg-[#17241C] text-gray-900 dark:text-[#F5EFE0] focus:ring-1 focus:ring-emerald-500 outline-none"
          />
          <button
            type="submit"
            disabled={addingExpense}
            className="sm:col-span-2 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 shadow-sm transition-all disabled:opacity-50"
          >
            {addingExpense ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{t('common.add')}</span>
          </button>
        </form>

        {/* Expenses List */}
        {expenses.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
            {expenses.map((exp, idx) => (
              <div
                key={exp._id}
                className="flex items-center justify-between p-2 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/50 dark:border-rose-900/30 text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="w-5 h-5 rounded-full bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="truncate">
                    <span className="font-bold text-gray-800 dark:text-gray-200 block truncate">{exp.description}</span>
                    <span className="text-[10px] text-gray-400 font-mono">{exp.date}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-extrabold text-rose-700 dark:text-rose-400 font-mono">
                    {exp.amount} {t('common.currency')}
                  </span>
                  <button
                    onClick={() => handleDeleteExpense(exp._id)}
                    className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Calendar Card */}
      <div className="bg-[#FCFAF5]/90 dark:bg-[#1C241F]/95 backdrop-blur-md rounded-2xl p-4 md:p-5 shadow-sm border border-[#E3DCB9] dark:border-[#2D3830]">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-100 dark:border-[#263A2A]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 dark:bg-[#1D2E21] rounded-lg text-emerald-600 dark:text-[#E8E1CE]">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-gray-900 dark:text-[#F5EFE0] leading-tight">
                  {t('reports.calendarTitle')}
                </h2>
                <InfoTip
                  title="إزاي تقرأ التقويم؟"
                  lines={[
                    'كل يوم بيعرض الفلوس اللي اتقبضت فعلاً في اليوم ده (مش قيمة الفواتير).',
                    'الربح المكتوب = ربح الفلوس المقبوضة فقط، قبل خصم مصاريف الشهر.',
                    'علامة الآجل معناها إن في فلوس لسه على العملاء من فواتير اليوم.',
                    'اضغط على أي يوم لتفاصيل فواتيره، وعلى زرار تقرير الشهر لملخص الشهر كله.',
                  ]}
                />
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />}
              </div>
              <p className="text-[11px] text-gray-500 dark:text-[#D5C7A3] font-medium">
                {currentMonthName} {year}
              </p>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <button
              onClick={handleOpenMonthlyModal}
              disabled={loadingMonthlyPreview}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-[#F5EFE0] text-[11px] font-bold rounded-lg shadow-sm transition-all disabled:opacity-50 border border-emerald-600/30"
            >
              {loadingMonthlyPreview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
              <span>{t('reports.sendMonthReport')}</span>
            </button>

            <button
              onClick={() => {
                setClearConfirmText('');
                setShowClearModal(true);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-300 text-[11px] font-semibold rounded-lg border border-rose-200 dark:border-rose-900/30 transition-all"
            >
              <Trash2 className="w-3 h-3" />
              <span>{t('reports.clearMonthRecords')}</span>
            </button>

            {/* Month Nav Buttons */}
            <div className="flex items-center bg-gray-100 dark:bg-[#1A281E] p-0.5 rounded-lg border border-gray-200/50 dark:border-[#263A2A]" dir="ltr">
              <button
                onClick={prevMonth}
                title={t('reports.prevMonth')}
                className="p-1 hover:bg-white dark:hover:bg-[#263A2A] rounded text-gray-600 dark:text-[#E8E1CE] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={today}
                className="px-2.5 py-0.5 text-[11px] font-bold text-gray-700 dark:text-[#F5EFE0] hover:bg-white dark:hover:bg-[#263A2A] rounded"
              >
                {t('reports.today')}
              </button>
              <button
                onClick={nextMonth}
                title={t('reports.nextMonth')}
                className="p-1 hover:bg-white dark:hover:bg-[#263A2A] rounded text-gray-600 dark:text-[#E8E1CE] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className={`grid grid-cols-7 gap-1.5 transition-opacity duration-200 ${loading ? 'opacity-60 pointer-events-none' : 'opacity-100'}`}>
          {/* Weekday Headers */}
          {daysHeader.map((d, idx) => (
            <div
              key={idx}
              className="text-center py-1 text-[11px] font-bold text-gray-400 dark:text-[#D5C7A3] uppercase tracking-tight"
            >
              {d}
            </div>
          ))}

          {/* Empty Lead Cells */}
          {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-[4.5rem] sm:h-24 bg-gray-50/20 dark:bg-[#1A281E]/30 rounded-lg" />
          ))}

          {/* Days */}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dayStr = dayNum < 10 ? `0${dayNum}` : `${dayNum}`;
            const monthStr = month < 10 ? `0${month}` : `${month}`;
            const fullDateStr = `${year}-${monthStr}-${dayStr}`;

            const snap = daysMap.get(fullDateStr);
            const isToday = fullDateStr === todayStr;
            const hasSales = snap && (snap.totalPaidRevenue ?? snap.totalRevenue) > 0;
            const hasDebt = snap && (snap.totalRemainingDebt ?? 0) > 0;
            const paidRev = snap ? (snap.totalPaidRevenue ?? snap.totalRevenue) : 0;
            const profit = snap ? snap.totalProfit : 0;
            const isProfitable = profit > 0;

            return (
              <button
                key={fullDateStr}
                onClick={() => handleDateClick(fullDateStr)}
                className={`h-[4.5rem] sm:h-24 p-1 sm:p-2 rounded-lg border text-right flex flex-col justify-between transition-all relative overflow-hidden group ${
                  isToday
                    ? 'border-emerald-600 bg-emerald-50/80 dark:bg-[#1F3324] ring-1 ring-emerald-500/30'
                    : hasSales
                    ? 'border-[#B5CBBE] dark:border-[#2D4635] bg-[#F5FAF6]/80 dark:bg-[#192B1E] hover:border-emerald-500 dark:hover:border-[#38523C]'
                    : 'border-[#E8E2CF] dark:border-[#263A2A] bg-[#FAF7EE]/60 dark:bg-[#17241C] hover:border-[#B5CBBE] dark:hover:border-[#38523C] hover:bg-emerald-50/40 dark:hover:bg-[#203325]'
                }`}
              >
                {/* Row 1: day number + indicator dots */}
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-xs sm:text-sm font-bold w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center shrink-0 ${
                      isToday
                        ? 'bg-emerald-600 text-white'
                        : 'text-gray-700 dark:text-[#E8E1CE] group-hover:text-emerald-600 dark:group-hover:text-[#F5EFE0]'
                    }`}
                  >
                    {dayNum}
                  </span>

                  <div className="flex items-center gap-0.5">
                    {snap && snap.totalProductionBatches > 0 && (
                      <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" title={`${snap.totalProductionBatches} دفعة إنتاج`} />
                    )}
                    {hasDebt && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="يوجد آجل غير مسدد" />
                    )}
                  </div>
                </div>

                {/* Row 2+3: revenue + profit/debt details */}
                {hasSales ? (
                  <div className="w-full space-y-0.5">
                    <div className="text-[11px] sm:text-xs font-extrabold text-emerald-700 dark:text-[#E6DCB8] truncate leading-tight">
                      {paidRev >= 1000 ? `${(paidRev / 1000).toFixed(1)}k` : paidRev.toFixed(0)}<span className="hidden sm:inline"> {t('common.currency')}</span>
                    </div>
                    <div className={`text-[10px] sm:text-[11px] font-bold truncate leading-tight ${
                      isProfitable
                        ? 'text-teal-600 dark:text-teal-400'
                        : 'text-rose-500 dark:text-rose-400'
                    }`}>
                      {isProfitable ? '+' : ''}{profit >= 1000 ? `${(profit / 1000).toFixed(1)}k` : profit.toFixed(0)}
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] text-gray-300 dark:text-[#4A6350]">
                    —
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend: what the colours/dots on each day mean */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 pt-3 border-t border-gray-100 dark:border-[#263A2A] text-[11px] text-gray-500 dark:text-[#D5C7A3]">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" /> عمليات إنتاج</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /> فيه آجل لسه ما اتسددش</span>
          <span>الرقم الأخضر = المحصّل · الرقم الصغير = الربح</span>
        </div>
      </div>

      {/* Day Details Modal */}
      {selectedDate && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto overscroll-contain"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedDate(null);
              setDayDetail(null);
            }
          }}
        >
          <div className="bg-white dark:bg-[#16251C] w-full max-w-2xl rounded-2xl shadow-2xl border border-gray-200 dark:border-[#2E4835] overflow-hidden flex flex-col my-auto max-h-[92vh] animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-3.5 sm:p-4 bg-gradient-to-r from-emerald-800 via-teal-900 to-emerald-950 text-[#F5EFE0] flex items-center justify-between border-b border-[#2E4835] shrink-0 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-700/60 border border-emerald-400/30 flex items-center justify-center text-emerald-200 shrink-0">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#F5EFE0] truncate">{t('reports.dayReportTitle')}</h3>
                  <p className="text-[11px] font-mono font-bold text-emerald-200/90 truncate">{selectedDate}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedDate(null);
                  setDayDetail(null);
                }}
                className="p-1.5 hover:bg-white/10 rounded-xl transition-colors text-[#F5EFE0] active:scale-90"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-4 flex-1 scroll-smooth">
              {loadingDetail ? (
                <div className="py-12 flex flex-col items-center justify-center text-gray-400">
                  <Loader2 className="w-7 h-7 animate-spin text-emerald-500 mb-2" />
                  <span className="text-xs font-semibold">{t('common.loading')}</span>
                </div>
              ) : dayDetail ? (
                <>
                  {/* Action Bar for Sending Daily Report */}
                  <div className="flex items-center justify-between gap-2 bg-emerald-50/70 dark:bg-[#1A281E] p-3 rounded-xl border border-emerald-200/60 dark:border-emerald-900/40">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                      {t('reports.performanceReportFor')} {selectedDate}:
                    </span>
                    <button
                      onClick={() => handleSendDailyReport(selectedDate)}
                      disabled={sendingReport}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-sm transition-all disabled:opacity-50"
                    >
                      {sendingReport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                      <span>{t('reports.sendReportByEmail')}</span>
                    </button>
                  </div>

                  {/* Summary Stat Cards Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="p-2.5 bg-emerald-50/80 dark:bg-[#1A2A1E] border border-emerald-200/70 dark:border-[#263A2A] rounded-xl text-center shadow-sm">
                      <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto mb-1" />
                      <div className="text-[10px] text-gray-500 dark:text-[#D5C7A3] font-semibold">
                        المحصّل (الإيرادات)
                        <InfoTip title="المحصّل في اليوم" lines={['الفلوس اللي اتقبضت فعلاً في اليوم ده، حتى لو كانت لفاتورة قديمة.']} className="ms-1" />
                      </div>
                      <div className="text-xs font-extrabold text-emerald-700 dark:text-[#E6DCB8] mt-0.5">
                        {Number(dayDetail.totalPaidRevenue ?? dayDetail.totalRevenue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t('common.currency')}
                      </div>
                    </div>

                    <div className="p-2.5 bg-amber-50/80 dark:bg-[#2A231E] border border-amber-200/70 dark:border-[#3A2E26] rounded-xl text-center shadow-sm">
                      <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 mx-auto mb-1" />
                      <div className="text-[10px] text-gray-500 dark:text-[#D5C7A3] font-semibold">
                        المتبقي (الآجل)
                        <InfoTip title="المتبقي (الآجل)" lines={['اللي لسه على العملاء من فواتير اليوم ده (أو فواتير اتدفع عليها في اليوم ده)، محسوب لحد آخر اليوم.']} className="ms-1" />
                      </div>
                      <div className="text-xs font-extrabold text-amber-700 dark:text-amber-400 mt-0.5">
                        {Number(dayDetail.totalRemainingDebt ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t('common.currency')}
                      </div>
                    </div>

                    <div className="p-2.5 bg-teal-50/80 dark:bg-[#1A2A1E] border border-teal-200/70 dark:border-[#263A2A] rounded-xl text-center shadow-sm">
                      <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400 mx-auto mb-1" />
                      <div className="text-[10px] text-gray-500 dark:text-[#D5C7A3] font-semibold">
                        الربح المحصّل (قبل المصاريف)
                        <InfoTip
                          title="ربح اليوم"
                          lines={[
                            'ربح الفلوس اللي اتقبضت في اليوم ده فقط: المبلغ المقبوض × نسبة ربح الفاتورة.',
                            'مصاريف الشهر الثابتة مش متخصمة هنا، بتتخصم مرة واحدة في تقرير الشهر.',
                          ]}
                          className="ms-1"
                        />
                      </div>
                      <div className="text-xs font-extrabold text-teal-700 dark:text-[#E6DCB8] mt-0.5">
                        {Number(dayDetail.totalProfit ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {t('common.currency')}
                      </div>
                    </div>

                    <div className="p-2.5 bg-blue-50/80 dark:bg-[#1A2A1E] border border-blue-200/70 dark:border-[#263A2A] rounded-xl text-center shadow-sm">
                      <Package className="w-4 h-4 text-blue-600 dark:text-blue-400 mx-auto mb-1" />
                      <div className="text-[10px] text-gray-500 dark:text-[#D5C7A3] font-semibold">
                        {t('reports.batchesProduced')}
                        <InfoTip title="عمليات الإنتاج" lines={['عدد دفعات التصنيع اللي اتسجلت في اليوم ده.']} className="ms-1" />
                      </div>
                      <div className="text-xs font-extrabold text-blue-700 dark:text-[#F5EFE0] mt-0.5">
                        {dayDetail.totalProductionBatches ?? 0} {Number(dayDetail.totalProductionBatches) === 1 ? 'عملية' : 'عمليات'}
                      </div>
                    </div>

                    <div className="p-2.5 bg-purple-50/80 dark:bg-[#1A2A1E] border border-purple-200/70 dark:border-[#263A2A] rounded-xl text-center shadow-sm col-span-2 sm:col-span-1">
                      <ShoppingCart className="w-4 h-4 text-purple-600 dark:text-purple-400 mx-auto mb-1" />
                      <div className="text-[10px] text-gray-500 dark:text-[#D5C7A3] font-semibold">
                        {t('reports.salesCount')}
                        <InfoTip title="عدد الفواتير" lines={['الفواتير اللي اتعملت في اليوم ده، أو اللي اتسدد عليها دفعة في اليوم ده.']} className="ms-1" />
                      </div>
                      <div className="text-xs font-extrabold text-purple-700 dark:text-[#F5EFE0] mt-0.5">
                        {dayDetail.totalSalesCount || dayDetail.invoicesBreakdown?.length || 0} {(Number(dayDetail.totalSalesCount || dayDetail.invoicesBreakdown?.length) === 1) ? 'فاتورة' : 'فواتير'}
                      </div>
                    </div>
                  </div>

                  {/* Invoices Breakdown Table */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold text-gray-900 dark:text-[#F5EFE0] flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Receipt className="w-4 h-4 text-emerald-600" />
                        <span>{t('reports.dailyInvoicesDetails')}</span>
                      </span>
                      <span className="text-[10px] font-normal text-gray-400">
                        {dayDetail.invoicesBreakdown?.length || 0} {t('reports.invoiceSuffix')}
                      </span>
                    </h4>

                    {dayDetail.invoicesBreakdown && dayDetail.invoicesBreakdown.length > 0 ? (
                      <div className="border border-gray-200/70 dark:border-[#263A2A] rounded-xl overflow-x-auto shadow-sm">
                        <table className="w-full text-xs text-right whitespace-nowrap">
                          <thead className="bg-gray-100/80 dark:bg-[#1A281E] text-gray-700 dark:text-[#D5C7A3] font-extrabold border-b border-gray-200/70 dark:border-[#263A2A]">
                            <tr>
                              <th className="p-2 text-center">#</th>
                              <th className="p-2 text-center">{t('reports.dateTime')}</th>
                              <th className="p-2 text-center">الإجمالي</th>
                              <th className="p-2 text-center">المحصّل اليوم</th>
                              <th className="p-2 text-center">المتبقي (الآجل)</th>
                              <th className="p-2 text-center">الحالة</th>
                              <th className="p-2">{t('reports.customerName')}</th>
                              <th className="p-2 hidden sm:table-cell">{t('reports.phoneNumber')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-[#263A2A] text-gray-700 dark:text-[#E8E1CE]">
                            {dayDetail.invoicesBreakdown.map((inv, idx) => {
                              const d = new Date(inv.soldAt);
                              const timeStr = d.toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit' });
                              const paidVal = inv.paidAmount ?? 0;
                              const remainingVal = inv.remainingAmount ?? Math.max(0, inv.total - paidVal);

                              let statusBadge = (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                  مدفوع بالكامل ✅
                                </span>
                              );

                              if (inv.paymentStatus === 'UNPAID' || remainingVal >= inv.total) {
                                statusBadge = (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                    غير مدفوع (آجل) ❌
                                  </span>
                                );
                              } else if (inv.paymentStatus === 'PARTIAL' || remainingVal > 0) {
                                statusBadge = (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                    {paidVal > 0 ? 'سداد دفعة ⏳' : 'آجل جزئي ⏳'}
                                  </span>
                                );
                              }

                              const isExpanded = expandedSaleId === inv.saleId;
                              return (
                                <React.Fragment key={inv.saleId}>
                                  <tr
                                    onClick={() => setExpandedSaleId(isExpanded ? null : inv.saleId)}
                                    className="hover:bg-emerald-50/40 dark:hover:bg-[#1A281E]/60 transition-colors cursor-pointer"
                                    title="اضغط لعرض بنود الفاتورة"
                                  >
                                    <td className="p-2 text-center font-bold">{idx + 1}</td>
                                    <td className="p-2 text-center font-mono text-[11px] text-gray-500 dark:text-gray-400">
                                      {timeStr}
                                    </td>
                                    <td className="p-2 text-center font-extrabold text-gray-900 dark:text-[#F5EFE0]">
                                      {inv.total.toLocaleString()} {t('common.currency')}
                                    </td>
                                    <td className="p-2 text-center font-extrabold text-emerald-600 dark:text-[#E6DCB8]">
                                      {paidVal.toLocaleString()} {t('common.currency')}
                                    </td>
                                    <td className={`p-2 text-center font-extrabold ${remainingVal > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-gray-400'}`}>
                                      {remainingVal.toLocaleString()} {t('common.currency')}
                                    </td>
                                    <td className="p-2 text-center">{statusBadge}</td>
                                    <td className="p-2 font-semibold text-gray-900 dark:text-[#F5EFE0]">{inv.customerName}</td>
                                    <td className="p-2 font-mono text-[11px] text-gray-500 hidden sm:table-cell">{inv.customerPhone}</td>
                                  </tr>
                                  {isExpanded && inv.items && inv.items.length > 0 && (
                                    <tr className="bg-emerald-50/20 dark:bg-[#16221A] border-b border-emerald-100 dark:border-emerald-950">
                                      <td colSpan={8} className="p-2.5 sm:p-3 whitespace-normal">
                                        <div className="bg-white/80 dark:bg-[#1A2A1E] rounded-xl p-3 border border-emerald-200/50 dark:border-[#2E4835] space-y-2">
                                          <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                                            <span>تفاصيل محتويات الفاتورة ({inv.receiptNumber}):</span>
                                            <span className="text-[10px] text-gray-400 font-normal">إجمالي الهامش: {inv.grossMargin?.toFixed(2)} {t('common.currency')}</span>
                                          </div>
                                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                            {inv.items.map((it, iIdx) => (
                                              <div key={iIdx} className="p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-brand-sage/10 text-xs flex justify-between items-center">
                                                <span className="font-semibold text-gray-800 dark:text-[#E8E1CE] truncate max-w-[130px]">{it.productName}</span>
                                                <span className="font-mono font-bold text-emerald-700 dark:text-[#E6DCB8]">
                                                  {it.quantity} {it.unit ? it.unit : ''} × {it.unitPrice.toFixed(2)} = {it.totalPrice.toFixed(2)}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-6 text-center bg-gray-50/50 dark:bg-[#1A281E]/40 rounded-xl text-gray-400 dark:text-[#9AA89C] text-xs">
                        {t('reports.noSalesThisDay')}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-6 text-gray-400 dark:text-[#9AA89C] text-xs">{t('reports.noDataRecorded')}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clear Snapshots Modal */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131E17] w-full max-w-sm rounded-2xl p-5 shadow-2xl border border-gray-100 dark:border-[#263A2A] space-y-3">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <Trash2 className="w-5 h-5" />
              <h3 className="text-sm font-bold text-gray-900 dark:text-[#F5EFE0]">
                {t('reports.clearMonthModalTitle')} {currentMonthName} {year}
              </h3>
            </div>
            <p className="text-xs text-gray-600 dark:text-[#E8E1CE] leading-relaxed">
              {t('reports.clearMonthConfirmMsg')} ({currentMonthName} {year})
            </p>
            <p className="text-xs text-rose-700 dark:text-rose-300 font-bold">
              الحذف نهائي ومفيش رجوع. اكتب كلمة «مسح» عشان تأكد:
            </p>
            <input
              value={clearConfirmText}
              onChange={(e) => setClearConfirmText(e.target.value)}
              placeholder="مسح"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-[#263A2A] bg-white dark:bg-[#17241C] text-gray-900 dark:text-[#F5EFE0] outline-none focus:ring-1 focus:ring-rose-500"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setShowClearModal(false)}
                className="px-3 py-1.5 text-xs font-semibold text-gray-600 dark:text-[#D5C7A3] hover:bg-gray-100 dark:hover:bg-[#1A281E] rounded-lg"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleClearMonthRecords}
                disabled={clearingLogs || clearConfirmText.trim() !== 'مسح'}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-sm flex items-center gap-1.5 disabled:opacity-50"
              >
                {clearingLogs && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{t('reports.clearAllNow')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Report Full Preview & Send Modal */}
      {showMonthlyModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto overscroll-contain"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowMonthlyModal(false);
              setMonthlyPreview(null);
            }
          }}
        >
          <div className="bg-white dark:bg-[#152319] w-full max-w-4xl rounded-2xl shadow-2xl border border-gray-200 dark:border-[#2D4532] overflow-hidden flex flex-col my-auto max-h-[94vh] animate-in fade-in zoom-in-95">
            
            {/* Header */}
            <div className="p-3.5 sm:p-4 bg-gradient-to-r from-emerald-800 via-teal-900 to-emerald-950 text-[#F5EFE0] flex items-center justify-between border-b border-[#2D4532] shrink-0 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-700/60 border border-emerald-400/30 flex items-center justify-center text-emerald-200 shadow-sm shrink-0">
                  <Mail className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-base font-extrabold text-[#F5EFE0] truncate">
                    تقرير أداء الشهر الشامل - شهر {currentMonthName} {year}
                  </h3>
                  <p className="text-[10px] sm:text-xs font-semibold text-emerald-200/90 truncate">
                    ملخص الإيرادات والأرباح والمصاريف والعمليات
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  onClick={handleSendMonthlyReport}
                  disabled={sendingReport || loadingMonthlyPreview || !monthlyPreview}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold rounded-xl shadow-md transition-all disabled:opacity-50 active:scale-95"
                >
                  {sendingReport ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{sendingReport ? 'إرسال...' : 'إرسال بالبريد'}</span>
                </button>

                <button
                  onClick={() => {
                    setShowMonthlyModal(false);
                    setMonthlyPreview(null);
                  }}
                  className="p-1.5 hover:bg-white/10 rounded-xl transition-colors text-[#F5EFE0] active:scale-90"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-3 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 flex-1 bg-gray-50/50 dark:bg-[#101813] scroll-smooth">
              {loadingMonthlyPreview ? (
                <div className="py-24 flex flex-col items-center justify-center text-gray-400">
                  <Loader2 className="w-10 h-10 animate-spin text-emerald-500 mb-3" />
                  <span className="text-sm font-bold text-gray-700 dark:text-gray-200">
                    جاري تجميع وتحضير بيانات التقرير الشهري...
                  </span>
                </div>
              ) : monthlyPreview ? (
                <>
                  {/* القسم الأول: كروت الإحصائيات الشهرية */}
                  <div className="space-y-3">
                    {/* إجمالي مبيعات الشهر (فواتير صدرت) */}
                    <div className="p-4 bg-blue-50/90 dark:bg-[#1A2230] border border-blue-300 dark:border-[#2E3F5A] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-blue-800 dark:text-blue-300 mb-1">
                        <Receipt className="w-4 h-4 text-blue-600" />
                        <span>إجمالي مبيعات الشهر (فواتير صدرت)</span>
                        <InfoTip
                          title="إجمالي مبيعات الشهر"
                          lines={[
                            'مجموع قيمة كل الفواتير اللي اتعملت في الشهر ده.',
                            'بيتحسب سواء العميل دفع أو لسه (آجل).',
                            'ده الرقم اللي بيقول "بعنا بكام"، مش "قبضنا كام".',
                          ]}
                        />
                      </div>
                      <div className="text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-300">
                        {fmt(monthlyPreview.totalInvoicedRevenue)} <span className="text-xs font-bold">{t('common.currency')}</span>
                      </div>
                      <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-1 font-medium">
                        قيمة كل الفواتير اللي اتعملت خلال الشهر، سواء اتدفعت أو لسه
                      </div>
                    </div>

                    {/* الصف الأول: كارتين باللون الأخضر */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 1. الإيرادات المحصلة (نقداً) */}
                      <div className="p-4 bg-emerald-50/90 dark:bg-[#1A2A1E] border border-emerald-300 dark:border-[#2E4835] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                          <DollarSign className="w-4 h-4 text-emerald-600" />
                          <span>الإيرادات المحصلة (نقداً)</span>
                          <InfoTip
                            title="الإيرادات المحصلة"
                            lines={[
                              'الفلوس اللي دخلت الخزنة فعلاً خلال الشهر (كل الدفعات المسجلة بتاريخ الشهر).',
                              'ممكن تكون من فواتير الشهر ده أو من فواتير شهور قبله، عشان كده مش لازم تساوي إجمالي المبيعات.',
                              'المبيعات والمحصّل مش بيتجمعوا: الفاتورة الآجلة بتظهر في المبيعات يوم ما اتعملت، وفي المحصّل يوم ما اتدفعت.',
                            ]}
                          />
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-[#E6DCB8]">
                          {fmt(monthlyPreview.totalPaidRevenue)} <span className="text-xs font-bold">{t('common.currency')}</span>
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-[#A8A296] mt-1 font-medium">
                          <strong className="text-emerald-700 dark:text-emerald-400">{fmt(monthlyPreview.paidFromMonthInvoices)}</strong> من فواتير الشهر + <strong className="text-emerald-700 dark:text-emerald-400">{fmt(monthlyPreview.paidFromEarlierInvoices)}</strong> من فواتير شهور سابقة
                        </div>
                      </div>

                      {/* 2. صافي الربح المحصل (الفعلي) */}
                      <div className="p-4 bg-emerald-50/90 dark:bg-[#1A2A1E] border border-emerald-300 dark:border-[#2E4835] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                          <TrendingUp className="w-4 h-4 text-emerald-600" />
                          <span>صافي الربح المحصّل (الفعلي)</span>
                          <InfoTip
                            title="صافي الربح الفعلي"
                            lines={[
                              'لكل دفعة اتقبضت: بنحسب نسبة الربح في الفاتورة (سعر البيع − تكلفة المنتج) ÷ سعر البيع، ونضربها في المبلغ المقبوض.',
                              'مجموع ده = الربح الإجمالي المحصّل.',
                              'بعدين بنخصم منه المصاريف الثابتة المسجلة للشهر (إيجار، كهرباء...).',
                              'الناتج هو اللي فعلاً كسبته بعد ما قبضت الفلوس ودفعت المصاريف.',
                            ]}
                          />
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-[#E6DCB8]">
                          {fmt(monthlyPreview.totalRealizedProfit)} <span className="text-xs font-bold">{t('common.currency')}</span>
                        </div>
                        <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
                          ربح الكاش المحصّل {fmt(monthlyPreview.totalRealizedGrossMargin)} − مصاريف الشهر {fmt(monthlyPreview.totalExpenses)}
                        </div>
                      </div>
                    </div>

                    {/* الصف الثاني: كارتين باللون الأصفر */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 3. المتبقي غير المدفوع (آجل) */}
                      <div className="p-4 bg-amber-50/90 dark:bg-[#2A231E] border border-amber-300 dark:border-[#3E2E26] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">
                          <Clock className="w-4 h-4 text-amber-600" />
                          <span>المتبقي غير المدفوع (آجل)</span>
                          <InfoTip
                            title="المتبقي غير المدفوع"
                            lines={[
                              'إجمالي اللي على العملاء لحد آخر الشهر: قيمة كل الفواتير ناقص كل اللي اتدفع منها.',
                              'بيشمل فواتير الشهر وكمان فواتير الشهور اللي فاتت لو لسه عليها فلوس.',
                              'ده مش ربح ولا مصروف، دي فلوس ليك عند العملاء.',
                            ]}
                          />
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-400">
                          {fmt(monthlyPreview.totalRemainingDebt)} <span className="text-xs font-bold">{t('common.currency')}</span>
                        </div>
                        <div className="text-[11px] text-amber-600 dark:text-amber-500 mt-1 font-medium">
                          {fmt(monthlyPreview.debtFromMonthInvoices)} من فواتير الشهر + {fmt(monthlyPreview.debtFromEarlierInvoices)} من شهور سابقة
                        </div>
                      </div>

                      {/* 4. صافي الربح غير المحصل (آجل) */}
                      <div className="p-4 bg-amber-50/90 dark:bg-[#2A231E] border border-amber-300 dark:border-[#3E2E26] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">
                          <Coins className="w-4 h-4 text-amber-600" />
                          <span>الربح المتوقع من الآجل</span>
                          <InfoTip
                            title="الربح المتوقع من الآجل"
                            lines={[
                              'الربح اللي هيتحقق لما العملاء يسددوا الديون اللي عليهم.',
                              'بيتحسب على المتبقي من كل فاتورة بنفس نسبة ربحها.',
                              'ده ربح إجمالي قبل المصاريف، ومش فلوس في إيدك لحد ما تتحصل.',
                            ]}
                          />
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-400">
                          {fmt(monthlyPreview.totalUnrealizedGrossMargin)} <span className="text-xs font-bold">{t('common.currency')}</span>
                        </div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 font-semibold">
                          ربح إجمالي (قبل المصاريف) هيتحقق لما العملاء يسددوا الديون
                        </div>
                      </div>
                    </div>

                    {/* الصف الثالث: كارتين للمصاريف الثابتة ودفعات الإنتاج */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 5. المصاريف الثابتة (أحمر) */}
                      <div className="p-4 bg-rose-50/90 dark:bg-[#2A1E1E] border border-rose-300 dark:border-[#3E2626] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-300 mb-1">
                          <Coins className="w-4 h-4 text-rose-600" />
                          <span>المصاريف الثابتة</span>
                          <InfoTip
                            title="المصاريف الثابتة"
                            lines={[
                              'مجموع المصاريف اللي اتسجلت للشهر (إيجار، كهرباء، شحن...).',
                              'بتتخصم مرة واحدة من الربح الشهري، مش من كل فاتورة.',
                            ]}
                          />
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-rose-700 dark:text-rose-400">
                          {(monthlyPreview.totalExpenses ?? 0).toLocaleString()} <span className="text-xs font-bold">{t('common.currency')}</span>
                        </div>
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 font-medium">
                          {monthlyPreview.expenses?.length || 0} بند مصروفات
                        </div>
                      </div>

                      {/* 6. دفعات الإنتاج (بنفسجي) */}
                      <div className="p-4 bg-purple-50/90 dark:bg-[#221A2A] border border-purple-300 dark:border-[#38263E] rounded-2xl text-center shadow-sm flex flex-col justify-center items-center">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-purple-800 dark:text-purple-300 mb-1">
                          <Factory className="w-4 h-4 text-purple-600" />
                          <span>دفعات الإنتاج</span>
                          <InfoTip
                            title="دفعات الإنتاج"
                            lines={[
                              'عدد عمليات التصنيع اللي اتعملت في الشهر، والكمية الكلية اللي اتصنعت.',
                              'تكلفة الخامات بتدخل في سعر تكلفة المنتج، فبتتخصم تلقائياً من ربح كل فاتورة عند البيع.',
                            ]}
                          />
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-purple-700 dark:text-[#E8D5B5]">
                          {monthlyPreview.totalProductionBatches ?? 0} <span className="text-xs font-bold">دفعة</span>
                        </div>
                        <div className="text-[11px] text-purple-600 dark:text-purple-400 mt-1 font-medium">
                          {monthlyPreview.totalQuantityProduced ?? 0} كمية مصنعة
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* القسم الثاني: تفاصيل عمليات البيع الشهرية */}
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between border-b border-gray-200 dark:border-[#263A2A] pb-2">
                      <h4 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-[#F5EFE0] flex items-center gap-2">
                        <Receipt className="w-4 h-4 text-emerald-600" />
                        <span>تفاصيل عمليات البيع الشهرية ({monthlyPreview.invoices?.length || 0} فاتورة)</span>
                      </h4>
                    </div>

                    {monthlyPreview.invoices && monthlyPreview.invoices.length > 0 ? (
                      <div className="border border-gray-200/70 dark:border-[#263A2A] rounded-xl overflow-x-auto shadow-sm bg-white dark:bg-[#16251C]">
                        <table className="w-full text-xs text-right whitespace-nowrap">
                          <thead className="bg-gray-100/90 dark:bg-[#1A281E] text-gray-700 dark:text-[#D5C7A3] font-extrabold border-b border-gray-200/70 dark:border-[#263A2A]">
                            <tr>
                              <th className="p-2.5 text-center">#</th>
                              <th className="p-2.5 text-center">التاريخ والوقت</th>
                              <th className="p-2.5 text-center">إجمالي الفاتورة</th>
                              <th className="p-2.5 text-center">المحصّل</th>
                              <th className="p-2.5 text-center">المتبقي</th>
                              <th className="p-2.5 text-center">الحالة</th>
                              <th className="p-2.5">اسم العميل</th>
                              <th className="p-2.5 hidden sm:table-cell">رقم التليفون</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-[#263A2A] text-gray-700 dark:text-[#E8E1CE]">
                            {monthlyPreview.invoices.map((inv: any, idx: number) => {
                              const d = new Date(inv.soldAt);
                              const dateStr = d.toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
                              const timeStr = d.toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit' });

                              let statusBadge = (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-900/40">
                                  <X className="w-3 h-3 text-rose-600" /> غير مدفوع
                                </span>
                              );

                              if (inv.paymentStatus === 'PAID') {
                                statusBadge = (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-900/40">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" /> مدفوع بالكامل
                                  </span>
                                );
                              } else if (inv.paymentStatus === 'PARTIAL') {
                                statusBadge = (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-900/40">
                                    <Clock className="w-3 h-3 text-amber-600" /> جزئي
                                  </span>
                                );
                              }

                              return (
                                <tr key={idx} className="hover:bg-gray-50/70 dark:hover:bg-[#1D2E22] transition-colors">
                                  <td className="p-2.5 text-center font-bold text-gray-500">{idx + 1}</td>
                                  <td className="p-2.5 text-center font-mono text-[11px] text-gray-600 dark:text-[#A8A296]">
                                    {dateStr} {timeStr}
                                  </td>
                                  <td className="p-2.5 text-center font-extrabold text-gray-900 dark:text-[#F5EFE0]">
                                    {(inv.total || 0).toLocaleString()} {t('common.currency')}
                                  </td>
                                  <td className="p-2.5 text-center font-extrabold text-emerald-600 dark:text-emerald-400">
                                    {(inv.paidAmount || 0).toLocaleString()} {t('common.currency')}
                                  </td>
                                  <td className="p-2.5 text-center font-extrabold text-rose-600 dark:text-rose-400">
                                    {(inv.remainingAmount || 0).toLocaleString()} {t('common.currency')}
                                  </td>
                                  <td className="p-2.5 text-center">{statusBadge}</td>
                                  <td className="p-2.5 font-bold text-gray-900 dark:text-[#F5EFE0]">{inv.customerName || 'عميل نقدي'}</td>
                                  <td className="p-2.5 font-mono text-[11px] text-gray-600 dark:text-[#A8A296] hidden sm:table-cell">{inv.customerPhone || '—'}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="py-6 text-center text-xs text-gray-400 bg-gray-50 dark:bg-[#16251C] rounded-xl border border-dashed border-gray-200 dark:border-[#263A2A]">
                        لا توجد فواتير مبيعات مسجلة في هذا الشهر
                      </div>
                    )}
                  </div>

                  {/* القسم الثالث: المصاريف الثابتة المسجلة للشهر */}
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between border-b border-gray-200 dark:border-[#263A2A] pb-2">
                      <h4 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-[#F5EFE0] flex items-center gap-2">
                        <Coins className="w-4 h-4 text-rose-600" />
                        <span>المصاريف الثابتة المسجلة للشهر ({monthlyPreview.expenses?.length || 0} بند)</span>
                      </h4>
                    </div>

                    {monthlyPreview.expenses && monthlyPreview.expenses.length > 0 ? (
                      <div className="border border-gray-200/70 dark:border-[#263A2A] rounded-xl overflow-x-auto shadow-sm bg-white dark:bg-[#16251C]">
                        <table className="w-full text-xs text-right whitespace-nowrap">
                          <thead className="bg-gray-100/90 dark:bg-[#1A281E] text-gray-700 dark:text-[#D5C7A3] font-extrabold border-b border-gray-200/70 dark:border-[#263A2A]">
                            <tr>
                              <th className="p-2.5 text-center">#</th>
                              <th className="p-2.5">سبب المصروف</th>
                              <th className="p-2.5 text-center">المبلغ</th>
                              <th className="p-2.5 text-center">التاريخ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-[#263A2A] text-gray-700 dark:text-[#E8E1CE]">
                            {monthlyPreview.expenses.map((exp: any, idx: number) => (
                              <tr key={idx} className="hover:bg-gray-50/70 dark:hover:bg-[#1D2E22] transition-colors">
                                <td className="p-2.5 text-center font-bold text-rose-500">{idx + 1}</td>
                                <td className="p-2.5 font-bold text-gray-900 dark:text-[#F5EFE0]">{exp.description}</td>
                                <td className="p-2.5 text-center font-extrabold text-rose-600 dark:text-rose-400">
                                  {(exp.amount || 0).toLocaleString()} {t('common.currency')}
                                </td>
                                <td className="p-2.5 text-center font-mono text-[11px] text-gray-500 dark:text-[#A8A296]">{exp.date}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="py-6 text-center text-xs text-gray-400 bg-gray-50 dark:bg-[#16251C] rounded-xl border border-dashed border-gray-200 dark:border-[#263A2A]">
                        لا توجد مصاريف ثابتة مسجلة في هذا الشهر
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

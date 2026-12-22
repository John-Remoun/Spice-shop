import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Droplet,
  ShoppingBag,
  Receipt,
  Factory,
  AlertTriangle,
  TrendingUp,
  ArrowUpRight,
  Package,
  X,
  Coins,
  Warehouse,
  FlaskConical,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { CalendarWidget } from '@/components/dashboard/CalendarWidget';
import { InfoTip } from '@/components/common/InfoTip';

interface RawMaterial {
  _id: string;
  name: string;
  form?: 'liquid' | 'solid';
  stockBase: number;
  weightedAverageCost: number;
  lowStockThresholdBase: number;
  baseUnit: string;
}

interface FinishedProduct {
  _id: string;
  name: string;
  stockUnits: number;
  lastKnownUnitCost: number;
  lowStockThresholdUnits: number;
}

interface Formula {
  _id: string;
  finishedProduct?: { _id: string };
}

interface PackagingMaterial {
  _id: string;
  name: string;
  materialType?: string;
  stockPcs: number;
  weightedAverageCost: number;
  lowStockThresholdPcs: number;
}

interface ProductionBatch {
  _id: string;
  batchNumber: string;
  formula?: { name: string };
  quantityProduced: number;
  createdAt: string;
}

interface Sale {
  _id: string;
  receiptNumber: string;
  totalAmount?: number;
  total?: number;
  grossMargin?: number;
  totalCost?: number;
  createdAt: string;
}

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [showInventoryModal, setShowInventoryModal] = useState(false);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const monthNamesAr = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  const isAr = i18n.language === 'ar';
  const currentMonthLabel = isAr ? monthNamesAr[currentMonth - 1] : new Date().toLocaleString('en-US', { month: 'short' });

  const { data: rawMaterials = [] } = useQuery<RawMaterial[]>({
    queryKey: ['raw-materials'],
    queryFn: async () => (await apiClient.get<RawMaterial[]>('/raw-materials')).data,
  });

  const { data: finishedProducts = [] } = useQuery<FinishedProduct[]>({
    queryKey: ['finished-products'],
    queryFn: async () => (await apiClient.get<FinishedProduct[]>('/finished-products')).data,
  });

  const { data: packagingMaterials = [] } = useQuery<PackagingMaterial[]>({
    queryKey: ['packaging'],
    queryFn: async () => (await apiClient.get<PackagingMaterial[]>('/packaging')).data,
  });

  const { data: batches = [] } = useQuery<ProductionBatch[]>({
    queryKey: ['production-batches'],
    queryFn: async () => (await apiClient.get<ProductionBatch[]>('/production-batches')).data,
  });

  const { data: sales = [] } = useQuery<Sale[]>({
    queryKey: ['sales'],
    queryFn: async () => (await apiClient.get<Sale[]>('/sales')).data,
  });

  const { data: formulas = [] } = useQuery<Formula[]>({
    queryKey: ['formulas'],
    queryFn: async () => (await apiClient.get<Formula[]>('/formulas')).data,
  });

  const { data: monthExpenses = [] } = useQuery<Array<{ amount: number }>>({
    queryKey: ['expenses', currentYear, currentMonth],
    queryFn: async () => (await apiClient.get(`/expenses?year=${currentYear}&month=${currentMonth}`)).data,
  });

  const totalMonthExpenses = monthExpenses.reduce((acc, e) => acc + (e.amount || 0), 0);

  const prevMonthNumber = currentMonth === 1 ? 12 : currentMonth - 1;
  const prevMonthYear = currentMonth === 1 ? currentYear - 1 : currentYear;
  const { data: prevMonthExpenses = [] } = useQuery<Array<{ amount: number }>>({
    queryKey: ['expenses', prevMonthYear, prevMonthNumber],
    queryFn: async () => (await apiClient.get(`/expenses?year=${prevMonthYear}&month=${prevMonthNumber}`)).data,
  });
  const totalPrevMonthExpenses = prevMonthExpenses.reduce((acc, e) => acc + (e.amount || 0), 0);

  // Month-by-month calculation: resets automatically every month
  // Counts only paid revenues and realized profit collected within the current month
  let currentMonthPaidRevenue = 0;
  let currentMonthRealizedProfit = 0;

  sales.forEach((s) => {
    const tot = s.totalAmount ?? s.total ?? 0;
    const margin = s.grossMargin ?? (tot - (s.totalCost ?? 0));
    const ratio = tot > 0 ? margin / tot : 0;
    const payments = (s as any).payments || [];

    if (payments.length > 0) {
      payments.forEach((p: any) => {
        const pDate = new Date(p.paidAt);
        if (pDate.getFullYear() === currentYear && pDate.getMonth() + 1 === currentMonth) {
          currentMonthPaidRevenue += (p.amount || 0);
          currentMonthRealizedProfit += (p.amount || 0) * ratio;
        }
      });
    } else if ((s as any).paidAmount > 0) {
      const d = new Date(s.createdAt);
      if (d.getFullYear() === currentYear && d.getMonth() + 1 === currentMonth) {
        currentMonthPaidRevenue += (s as any).paidAmount;
        currentMonthRealizedProfit += (s as any).paidAmount * ratio;
      }
    }
  });

  // Current month net profit deducts the fixed expenses of this month
  const currentMonthNetProfit = currentMonthRealizedProfit - totalMonthExpenses;

  // Previous month for trend calculation
  const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;
  let prevMonthPaidRevenue = 0;
  let prevMonthRealizedProfit = 0;

  sales.forEach((s) => {
    const tot = s.totalAmount ?? s.total ?? 0;
    const margin = s.grossMargin ?? (tot - (s.totalCost ?? 0));
    const ratio = tot > 0 ? margin / tot : 0;
    const payments = (s as any).payments || [];
    if (payments.length > 0) {
      payments.forEach((p: any) => {
        const pDate = new Date(p.paidAt);
        if (pDate.getFullYear() === prevYear && pDate.getMonth() + 1 === prevMonth) {
          prevMonthPaidRevenue += (p.amount || 0);
          prevMonthRealizedProfit += (p.amount || 0) * ratio;
        }
      });
    } else if ((s as any).paidAmount > 0) {
      const d = new Date(s.createdAt);
      if (d.getFullYear() === prevYear && d.getMonth() + 1 === prevMonth) {
        prevMonthPaidRevenue += (s as any).paidAmount;
        prevMonthRealizedProfit += (s as any).paidAmount * ratio;
      }
    }
  });

  const prevMonthNetProfit = prevMonthRealizedProfit - totalPrevMonthExpenses;

  const revenueTrend = prevMonthPaidRevenue > 0
    ? ((currentMonthPaidRevenue - prevMonthPaidRevenue) / prevMonthPaidRevenue) * 100
    : null;
  const profitTrend = prevMonthNetProfit !== 0
    ? ((currentMonthNetProfit - prevMonthNetProfit) / Math.abs(prevMonthNetProfit)) * 100
    : null;

  // Sparkline: last 6 months revenue
  const sparklineRevenue = useMemo(() => {
    const months: number[] = [];
    for (let i = 5; i >= 0; i--) {
      let m = currentMonth - i;
      let y = currentYear;
      if (m <= 0) { m += 12; y -= 1; }
      let rev = 0;
      sales.forEach((s) => {
        const payments = (s as any).payments || [];
        if (payments.length > 0) {
          payments.forEach((p: any) => {
            const pd = new Date(p.paidAt);
            if (pd.getFullYear() === y && pd.getMonth() + 1 === m) rev += (p.amount || 0);
          });
        } else if ((s as any).paidAmount > 0) {
          const d = new Date(s.createdAt);
          if (d.getFullYear() === y && d.getMonth() + 1 === m) rev += (s as any).paidAmount;
        }
      });
      months.push(rev);
    }
    return months;
  }, [sales, currentMonth, currentYear]);

  const toSparklinePoints = (data: number[], w = 100, h = 28) => {
    if (data.length < 2) return '';
    const max = Math.max(...data, 1);
    return data.map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - (v / max) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  };

  const lowStockRM = rawMaterials.filter((m) => m.stockBase <= m.lowStockThresholdBase);
  const lowStockFP = finishedProducts.filter((p) => p.stockUnits <= p.lowStockThresholdUnits);
  const lowStockPkg = packagingMaterials.filter((p) => p.stockPcs <= p.lowStockThresholdPcs);

  const totalLowStock = lowStockRM.length + lowStockFP.length + lowStockPkg.length;

  // Inventory valuation breakdown
  const rawMaterialsValue = rawMaterials.reduce((acc, m) => acc + m.stockBase * m.weightedAverageCost, 0);
  const packagingValue = packagingMaterials.reduce((acc, p) => acc + p.stockPcs * p.weightedAverageCost, 0);

  const pureFinishedProducts = finishedProducts.filter((p) => formulas.filter((f) => f.finishedProduct?._id === p._id).length === 0);
  const compositeProducts = finishedProducts.filter((p) => formulas.filter((f) => f.finishedProduct?._id === p._id).length >= 1);
  const pureFinishedValue = pureFinishedProducts.reduce((acc, p) => acc + p.stockUnits * p.lastKnownUnitCost, 0);
  const compositeValue = compositeProducts.reduce((acc, p) => acc + p.stockUnits * p.lastKnownUnitCost, 0);

  const totalInventoryValue = rawMaterialsValue + packagingValue + pureFinishedValue + compositeValue;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl text-brand-forest dark:text-brand-sand">
          {t('nav.dashboard')}
        </h1>
      </div>

      {/* KPI Cards - Row 1: Ingredients | Finished Products | Inventory Value */}
      {/* Row 2: Low Stock | Sales Revenue | Net Profit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Total Ingredients */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#FAF7EF] dark:bg-brand-slate/90 border border-brand-sage/20 rounded-2xl p-4 flex items-center justify-between shadow-sm hover:shadow-md transition-all border-e-[6px] border-e-brand-forest"
        >
          <div className="w-12 h-12 rounded-full bg-[#D1E4D2] dark:bg-brand-forest/20 text-brand-forest dark:text-brand-accentGreen flex items-center justify-center shrink-0">
            <Droplet size={24} />
          </div>
          <div className="text-end">
            <p className="text-xs font-bold text-gray-500 dark:text-brand-sage mb-1">{t('rawMaterials.totalIngredients')}</p>
            <p className="text-2xl font-display font-extrabold text-brand-forest dark:text-brand-accentGreen">
              {rawMaterials.length}
            </p>
          </div>
        </motion.div>

        {/* 2. Finished Products */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-[#FAF7EF] dark:bg-brand-slate/90 border border-brand-sage/20 rounded-2xl p-4 flex items-center justify-between shadow-sm hover:shadow-md transition-all border-e-[6px] border-e-brand-sage"
        >
          <div className="w-12 h-12 rounded-full bg-[#E8F0E7] dark:bg-brand-sage/20 text-brand-sage flex items-center justify-center shrink-0">
            <ShoppingBag size={24} />
          </div>
          <div className="text-end">
            <p className="text-xs font-bold text-gray-500 dark:text-brand-sage mb-1">{t('nav.finishedProducts')}</p>
            <p className="text-2xl font-display font-extrabold text-brand-sage">
              {finishedProducts.length}
            </p>
          </div>
        </motion.div>

        {/* 3. Total Inventory Value (Clickable) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          onClick={() => setShowInventoryModal(true)}
          className="bg-[#FAF7EF] dark:bg-brand-slate/90 border border-brand-sage/20 rounded-2xl p-4 flex items-center justify-between shadow-sm hover:shadow-md transition-all border-e-[6px] border-e-brand-ochre cursor-pointer hover:ring-2 hover:ring-brand-ochre/40"
        >
          <div className="w-12 h-12 rounded-full bg-[#FAEFD6] dark:bg-brand-ochre/15 text-[#A37830] dark:text-brand-ochre flex items-center justify-center shrink-0">
            <Warehouse size={24} />
          </div>
          <div className="text-end">
            <p className="text-xs font-bold text-gray-500 dark:text-brand-sage flex items-center justify-end gap-1 mb-1">
              <span>{t('dashboard.totalInventoryValue')}</span>
              <span className="text-[10px] text-brand-ochre underline font-normal">{t('dashboard.detailsHint')}</span>
            </p>
            <p className="text-xl font-display font-extrabold text-[#A37830] dark:text-brand-ochre">
              {totalInventoryValue.toFixed(0)} <span className="text-sm font-bold">{t('common.currency')}</span>
            </p>
          </div>
        </motion.div>

        {/* 4. Low Stock Items (Clickable to open details modal) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          onClick={() => setShowLowStockModal(true)}
          className={`bg-[#FAF7EF] dark:bg-brand-slate/90 border border-brand-sage/20 rounded-2xl p-4 flex items-center justify-between shadow-sm hover:shadow-md transition-all border-e-[6px] border-e-amber-500 cursor-pointer ${
            totalLowStock > 0 ? 'ring-2 ring-amber-500/40' : ''
          }`}
        >
          <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${totalLowStock > 0 ? 'bg-amber-100 text-amber-600 animate-pulse' : 'bg-brand-sage/20 text-brand-forest dark:text-brand-sand'}`}>
            <AlertTriangle size={24} />
          </div>
          <div className="text-end">
            <p className="text-xs font-bold text-gray-500 dark:text-brand-sage flex items-center justify-end gap-1 mb-1">
              <span>{t('dashboard.lowStockItems')}</span>
              <span className="text-[10px] text-amber-600 underline font-normal">{t('dashboard.detailsHint')}</span>
            </p>
            <p className={`text-2xl font-display font-extrabold ${totalLowStock > 0 ? 'text-amber-600' : 'text-brand-forest dark:text-brand-sand'}`}>
              {totalLowStock}
            </p>
          </div>
        </motion.div>

        {/* 5. إجمالي إيرادات المبيعات (الشهر الحالي) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-[#FAF7EF] dark:bg-brand-slate/90 border border-brand-sage/20 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-all border-e-[6px] border-e-brand-forest"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="w-12 h-12 rounded-full bg-[#D1E4D2] dark:bg-brand-forest/20 text-brand-forest dark:text-brand-accentGreen flex items-center justify-center shrink-0">
              <TrendingUp size={24} />
            </div>
            <div className="text-end">
              <p className="text-xs font-bold text-gray-500 dark:text-brand-sage mb-1">
                {t('dashboard.totalSalesRevenue')} ({currentMonthLabel})
                <InfoTip
                  title="إيرادات الشهر (المحصّل)"
                  lines={[
                    'الفلوس اللي دخلت فعلاً خلال الشهر الحالي (كل الدفعات بتاريخ الشهر).',
                    'مش قيمة الفواتير: الفاتورة الآجلة مش بتتحسب هنا إلا لما العميل يدفع.',
                    'النسبة المئوية جنب الرقم = مقارنة بالمحصّل في الشهر اللي فات كله: (هذا الشهر − الشهر اللي فات) ÷ الشهر اللي فات.',
                    'أخضر = زيادة، أحمر = نقص. في أول الشهر بتطلع سالبة (حتى -100%) لأن التحصيل لسه بدأ، وبتتعدل كل ما يتحصل فلوس.',
                    'لو الشهر اللي فات ما اتحصلش فيه حاجة، النسبة بتختفي.',
                  ]}
                  className="ms-1"
                />
              </p>
              <div className="flex items-center justify-end gap-2">
                <p className="text-2xl font-display font-extrabold text-brand-forest dark:text-brand-accentGreen">
                  {currentMonthPaidRevenue.toFixed(2)} <span className="text-base font-bold">{t('common.currency')}</span>
                </p>
                {revenueTrend !== null && (
                  <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${revenueTrend >= 0 ? 'bg-brand-forest/10 text-brand-forest dark:bg-brand-accentGreen/15 dark:text-brand-accentGreen' : 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400'}`}>
                    {revenueTrend >= 0 ? '+' : ''}{revenueTrend.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </div>
          <svg viewBox="0 0 100 28" className="w-full h-7 mt-1" preserveAspectRatio="none">
            <polyline
              points={toSparklinePoints(sparklineRevenue)}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-brand-forest/40 dark:text-brand-accentGreen/50"
            />
          </svg>
        </motion.div>

        {/* 6. صافي الربح (الشهر الحالي) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="bg-[#FAF7EF] dark:bg-brand-slate/90 border border-brand-sage/20 rounded-2xl p-4 flex flex-col shadow-sm hover:shadow-md transition-all border-e-[6px] border-e-brand-accentGreen"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="w-12 h-12 rounded-full bg-[#D6EDE0] dark:bg-brand-accentGreen/20 text-brand-accentGreen flex items-center justify-center shrink-0">
              <Coins size={26} />
            </div>
            <div className="text-end">
              <p className="text-xs font-bold text-gray-500 dark:text-brand-sage mb-1">
                {t('dashboard.netProfit')} ({currentMonthLabel})
                <InfoTip
                  title="صافي الربح (الفعلي)"
                  lines={[
                    'ربح الفلوس اللي اتقبضت في الشهر: لكل دفعة، المبلغ × نسبة ربح الفاتورة (سعر البيع − تكلفة المنتج).',
                    'بعدين بنخصم مصاريف الشهر الثابتة (إيجار، كهرباء...).',
                    'الأرباح على الفواتير الآجلة بتظهر هنا لما تتحصل بس.',
                    'النسبة المئوية جنب الرقم = مقارنة بصافي ربح الشهر اللي فات (بمصاريفه هو): (هذا الشهر − الشهر اللي فات) ÷ الشهر اللي فات.',
                    'أخضر = تحسن، أحمر = تراجع. في أول الشهر بتطلع سالبة لأن التحصيل لسه بدأ والمصاريف بتتسجل الأول.',
                    'نفس الرقم في تقرير الشهر المبعوت بالإيميل.',
                  ]}
                  className="ms-1"
                />
              </p>
              <div className="flex items-center justify-end gap-2">
                <p className="text-2xl font-display font-extrabold text-brand-accentGreen">
                  {currentMonthNetProfit.toFixed(2)} <span className="text-base font-bold">{t('common.currency')}</span>
                </p>
                {profitTrend !== null && (
                  <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${profitTrend >= 0 ? 'bg-brand-accentGreen/10 text-brand-accentGreen' : 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400'}`}>
                    {profitTrend >= 0 ? '+' : ''}{profitTrend.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>
          </div>
          <svg viewBox="0 0 100 28" className="w-full h-7 mt-1" preserveAspectRatio="none">
            <polyline
              points={toSparklinePoints(sparklineRevenue)}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-brand-accentGreen/40 dark:text-brand-accentGreen/60"
            />
          </svg>
        </motion.div>
      </div>

      {/* Quick Action Navigation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/production"
          className="card-botanical hover:shadow-lg transition-all group flex items-center justify-between border-s-4 border-s-brand-forest"
        >
          <div className="flex items-center gap-3">
            <Factory size={22} className="text-brand-forest dark:text-brand-sand" />
            <div>
              <h3 className="font-display font-semibold text-brand-forest dark:text-brand-sand">
                {t('dashboard.runProductionBatch')}
              </h3>
              <p className="text-xs text-brand-sage">{t('dashboard.produceSubtitle')}</p>
            </div>
          </div>
          <ArrowUpRight size={18} className="text-brand-sage group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform rtl:rotate-180" />
        </Link>

        <Link
          to="/sales"
          className="card-botanical hover:shadow-lg transition-all group flex items-center justify-between border-s-4 border-s-emerald-600"
        >
          <div className="flex items-center gap-3">
            <Receipt size={22} className="text-emerald-600" />
            <div>
              <h3 className="font-display font-semibold text-brand-forest dark:text-brand-sand">
                {t('dashboard.posRegister')}
              </h3>
              <p className="text-xs text-brand-sage">{t('dashboard.posSubtitle')}</p>
            </div>
          </div>
          <ArrowUpRight size={18} className="text-brand-sage group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform rtl:rotate-180" />
        </Link>

        <Link
          to="/raw-materials"
          className="card-botanical hover:shadow-lg transition-all group flex items-center justify-between border-s-4 border-s-amber-600"
        >
          <div className="flex items-center gap-3">
            <Droplet size={22} className="text-amber-600" />
            <div>
              <h3 className="font-display font-semibold text-brand-forest dark:text-brand-sand">
                {t('dashboard.logPurchases')}
              </h3>
              <p className="text-xs text-brand-sage">{t('dashboard.purchasesSubtitle')}</p>
            </div>
          </div>
          <ArrowUpRight size={18} className="text-brand-sage group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform rtl:rotate-180" />
        </Link>
      </div>

      {/* Interactive Performance Calendar & Daily Report Widget */}
      <CalendarWidget />

      {/* Inventory Value Breakdown Modal */}
      {showInventoryModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131E17] w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-gray-100 dark:border-[#263A2A] space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#263A2A] pb-3">
              <div className="flex items-center gap-2 text-brand-ochre">
                <Warehouse className="w-5 h-5" />
                <h3 className="text-base font-bold text-gray-900 dark:text-[#F5EFE0]">
                  {t('dashboard.inventoryValueModalTitle')}
                </h3>
              </div>
              <button
                onClick={() => setShowInventoryModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto flex-1">
              {/* Raw Materials */}
              <div className="p-3.5 rounded-xl bg-[#D1E4D2]/40 dark:bg-brand-forest/10 border border-brand-forest/20 dark:border-brand-forest/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#D1E4D2] dark:bg-brand-forest/20 text-brand-forest dark:text-brand-accentGreen flex items-center justify-center">
                    <Droplet size={16} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-800 dark:text-gray-100">{t('dashboard.rawMaterialsCategory')}</p>
                    <p className="text-[11px] text-gray-500">{rawMaterials.length} {t('dashboard.itemsCount')}</p>
                  </div>
                </div>
                <p className="font-extrabold text-brand-forest dark:text-brand-accentGreen text-sm">
                  {rawMaterialsValue.toFixed(2)} {t('common.currency')}
                </p>
              </div>

              {/* Packaging */}
              <div className="p-3.5 rounded-xl bg-[#E8F0E7]/60 dark:bg-brand-sage/10 border border-brand-sage/30 dark:border-brand-sage/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#E8F0E7] dark:bg-brand-sage/20 text-brand-sage flex items-center justify-center">
                    <Package size={16} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-800 dark:text-gray-100">{t('dashboard.packagingCategory')}</p>
                    <p className="text-[11px] text-gray-500">{packagingMaterials.length} {t('dashboard.itemsCount')}</p>
                  </div>
                </div>
                <p className="font-extrabold text-brand-sage text-sm">
                  {packagingValue.toFixed(2)} {t('common.currency')}
                </p>
              </div>

              {/* Pure Finished Products */}
              <div className="p-3.5 rounded-xl bg-[#FAEFD6]/60 dark:bg-brand-ochre/10 border border-brand-ochre/30 dark:border-brand-ochre/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#FAEFD6] dark:bg-brand-ochre/15 text-[#A37830] dark:text-brand-ochre flex items-center justify-center">
                    <ShoppingBag size={16} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-800 dark:text-gray-100">{t('dashboard.pureFinishedCategory')}</p>
                    <p className="text-[11px] text-gray-500">{pureFinishedProducts.length} {t('dashboard.itemsCount')}</p>
                  </div>
                </div>
                <p className="font-extrabold text-[#A37830] dark:text-brand-ochre text-sm">
                  {pureFinishedValue.toFixed(2)} {t('common.currency')}
                </p>
              </div>

              {/* Composite Products */}
              <div className="p-3.5 rounded-xl bg-[#D6EDE0]/60 dark:bg-brand-accentGreen/10 border border-brand-accentGreen/30 dark:border-brand-accentGreen/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#D6EDE0] dark:bg-brand-accentGreen/20 text-brand-accentGreen flex items-center justify-center">
                    <FlaskConical size={16} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-800 dark:text-gray-100">{t('dashboard.compositeProductsCategory')}</p>
                    <p className="text-[11px] text-gray-500">{compositeProducts.length} {t('dashboard.itemsCount')}</p>
                  </div>
                </div>
                <p className="font-extrabold text-brand-accentGreen text-sm">
                  {compositeValue.toFixed(2)} {t('common.currency')}
                </p>
              </div>

              {/* Total Row */}
              <div className="p-3.5 rounded-xl bg-gray-100 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <p className="font-bold text-sm text-gray-800 dark:text-gray-100">{t('dashboard.totalInventoryValue')}</p>
                <p className="font-extrabold text-gray-900 dark:text-white text-base">
                  {totalInventoryValue.toFixed(2)} {t('common.currency')}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-[#263A2A] flex justify-end">
              <button
                onClick={() => setShowInventoryModal(false)}
                className="btn-primary px-5 py-2 text-xs font-bold"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comprehensive Low Stock Items Details Modal */}
      {showLowStockModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#131E17] w-full max-w-2xl rounded-2xl p-6 shadow-2xl border border-gray-100 dark:border-[#263A2A] space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-[#263A2A] pb-3">
              <div className="flex items-center gap-2 text-amber-600">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="text-base font-bold text-gray-900 dark:text-[#F5EFE0]">
                  {t('dashboard.lowStockModalTitle')} ({totalLowStock})
                </h3>
              </div>
              <button
                onClick={() => setShowLowStockModal(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-4 pr-1 text-xs">
              {totalLowStock === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-brand-sand dark:bg-brand-slate flex items-center justify-center mb-3 border border-brand-lightBorder dark:border-brand-darkBorder">
                    <AlertTriangle size={24} className="text-brand-sage" />
                  </div>
                  <p className="font-display font-semibold text-sm text-brand-forest dark:text-brand-beige">{t('dashboard.noLowStockItems')}</p>
                </div>
              ) : (
                <>
                  {/* Raw Materials Section */}
                  {lowStockRM.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5 border-b pb-1">
                        <Droplet size={14} /> {t('dashboard.rawMaterialsCategory')} ({lowStockRM.length})
                      </h4>
                      <div className="space-y-1.5">
                        {lowStockRM.map((m) => {
                          const pct = m.lowStockThresholdBase > 0 ? Math.min((m.stockBase / m.lowStockThresholdBase) * 100, 100) : 0;
                          const barColor = pct < 30 ? 'bg-red-500' : pct < 70 ? 'bg-amber-500' : 'bg-brand-sage';
                          return (
                            <div key={m._id} className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
                              <div className="flex items-center justify-between mb-1.5">
                                <div>
                                  <strong className="text-gray-800 dark:text-gray-100 text-xs block">{m.name}</strong>
                                  <span className="text-[11px] text-gray-500">{t('dashboard.minThreshold')} {m.lowStockThresholdBase} {m.baseUnit}</span>
                                </div>
                                <div className="text-end">
                                  <span className="font-extrabold text-rose-600 text-xs block">{m.stockBase} {m.baseUnit}</span>
                                  <Link to="/raw-materials" onClick={() => setShowLowStockModal(false)} className="text-[10px] text-amber-700 dark:text-amber-400 underline font-bold">
                                    {t('dashboard.logSupplyAction')}
                                  </Link>
                                </div>
                              </div>
                              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Packaging Section */}
                  {lowStockPkg.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-bold text-brand-sage flex items-center gap-1.5 border-b pb-1">
                        <Package size={14} /> {t('dashboard.packagingCategory')} ({lowStockPkg.length})
                      </h4>
                      <div className="space-y-1.5">
                        {lowStockPkg.map((p) => {
                          const pct = p.lowStockThresholdPcs > 0 ? Math.min((p.stockPcs / p.lowStockThresholdPcs) * 100, 100) : 0;
                          const barColor = pct < 30 ? 'bg-red-500' : pct < 70 ? 'bg-amber-500' : 'bg-brand-sage';
                          return (
                            <div key={p._id} className="p-2.5 rounded-xl bg-[#E8F0E7]/50 dark:bg-brand-sage/10 border border-brand-sage/30 dark:border-brand-sage/20">
                              <div className="flex items-center justify-between mb-1.5">
                                <div>
                                  <strong className="text-gray-800 dark:text-gray-100 text-xs block">{p.name}</strong>
                                  <span className="text-[11px] text-gray-500">{t('dashboard.minThreshold')} {p.lowStockThresholdPcs} {t('common.pcs')}</span>
                                </div>
                                <div className="text-end">
                                  <span className="font-extrabold text-rose-600 text-xs block">{p.stockPcs} {t('common.pcs')}</span>
                                  <Link to="/packaging" onClick={() => setShowLowStockModal(false)} className="text-[10px] text-brand-sage underline font-bold">
                                    {t('dashboard.addPackagingAction')}
                                  </Link>
                                </div>
                              </div>
                              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Finished Products Section */}
                  {lowStockFP.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-bold text-brand-forest dark:text-brand-accentGreen flex items-center gap-1.5 border-b pb-1">
                        <ShoppingBag size={14} /> {t('dashboard.finishedProductsCategory')} ({lowStockFP.length})
                      </h4>
                      <div className="space-y-1.5">
                        {lowStockFP.map((p) => {
                          const pct = p.lowStockThresholdUnits > 0 ? Math.min((p.stockUnits / p.lowStockThresholdUnits) * 100, 100) : 0;
                          const barColor = pct < 30 ? 'bg-red-500' : pct < 70 ? 'bg-amber-500' : 'bg-brand-sage';
                          return (
                            <div key={p._id} className="p-2.5 rounded-xl bg-[#D1E4D2]/40 dark:bg-brand-forest/10 border border-brand-forest/20 dark:border-brand-forest/30">
                              <div className="flex items-center justify-between mb-1.5">
                                <div>
                                  <strong className="text-gray-800 dark:text-gray-100 text-xs block">{p.name}</strong>
                                  <span className="text-[11px] text-gray-500">{t('dashboard.minThreshold')} {p.lowStockThresholdUnits} {t('common.pcs')}</span>
                                </div>
                                <div className="text-end">
                                  <span className="font-extrabold text-rose-600 text-xs block">{p.stockUnits} {t('common.pcs')}</span>
                                  <Link to="/production" onClick={() => setShowLowStockModal(false)} className="text-[10px] text-brand-forest dark:text-brand-accentGreen underline font-bold">
                                    {t('dashboard.runProductionAction')}
                                  </Link>
                                </div>
                              </div>
                              <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-[#263A2A] flex justify-end">
              <button
                onClick={() => setShowLowStockModal(false)}
                className="btn-primary px-5 py-2 text-xs font-bold"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

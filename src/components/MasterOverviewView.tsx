import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { DashboardFilters, Language, SaleRecord, SalesAnalyticsResult } from '../types/sales';
import type { GrowthComparisonRow, MasterSalesReport } from '../types/masterReport';
import type { MasterDateRangeSummary } from '../utils/masterDateFilter';
import type { DashboardTallyCheck } from '../utils/salesAnalytics';
import { computeAnnual2026Breakdown } from '../utils/staffAnalytics';
import { formatCompactRM, formatRM } from '../utils/i18n';
import { RevenueTrendChart } from './Charts';
import { DivisionMonthlyStackedChart, YearComparisonChart } from './MasterCharts';
import type { TrendGranularity } from './OverviewView';

interface MasterOverviewViewProps {
  report: MasterSalesReport;
  lang: Language;
  dateSummary?: MasterDateRangeSummary;
  liveAnalytics?: SalesAnalyticsResult | null;
  liveRecords?: SaleRecord[];
  hasLiveData1?: boolean;
  tallyCheck?: DashboardTallyCheck | null;
  filters?: DashboardFilters;
  chartGranularity?: TrendGranularity;
  onGranularityChange?: (g: TrendGranularity) => void;
  onApplyDashboardPeriod?: () => void;
  onNavigateTab: (tab: 'b2b' | 'b2c' | 'sales-target' | 'workshop' | 'products' | 'transactions') => void;
  onConnectLiveSheets?: () => void;
}

export function GrowthCell({ pct }: { pct: number | null | undefined }) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) {
    return <span className="text-slate-400 tabular-nums">—</span>;
  }
  const positive = pct >= 0;
  return (
    <span className={`tabular-nums font-medium ${positive ? 'text-emerald-700' : 'text-red-600'}`}>
      {positive ? `+${pct.toFixed(1)}%` : `${pct.toFixed(1)}%`}
    </span>
  );
}

export function MasterOverviewView({
  report,
  lang,
  dateSummary,
  liveAnalytics,
  liveRecords = [],
  hasLiveData1 = false,
  tallyCheck,
  filters,
  chartGranularity = 'auto',
  onGranularityChange,
  onApplyDashboardPeriod,
  onNavigateTab,
  onConnectLiveSheets,
}: MasterOverviewViewProps) {
  const [chartView, setChartView] = useState<'chart' | 'table'>('chart');

  const annual2026 = useMemo(
    () => computeAnnual2026Breakdown(report, liveRecords, hasLiveData1),
    [report, liveRecords, hasLiveData1]
  );

  const latestMonthlyTargets =
    report.monthlyTargets[report.monthlyTargets.length - 1] ?? null;

  const isFiltered = Boolean(dateSummary?.isFiltered);
  const displayed2026Total = isFiltered ? dateSummary!.total2026 : report.monthly2026Total;
  const displayed2025Total = isFiltered ? dateSummary!.total2025 : report.monthly2025Total;
  const yoyComparisonPct = isFiltered
    ? dateSummary!.yoyPct
    : report.monthly2025Total > 0
    ? ((report.monthly2026Total - report.monthly2025Total) / report.monthly2025Total) * 100
    : null;

  const ytdProgressPct =
    report.annualTarget.target > 0
      ? Math.min((displayed2026Total / report.annualTarget.target) * 100, 100)
      : 0;

  const selectedSet = isFiltered ? new Set(dateSummary!.selectedMonthIndices) : null;
  const isBm = lang === 'bm';

  // Non-sales items separated from Dashboard Sales & Data 1
  const masterNonSalesTotal = report.onlineOtherCosts.reduce((sum, c) => sum + c.amount, 0);
  const masterMarketing =
    report.onlineOtherCosts.find((c) => /marketing/i.test(c.name))?.amount ?? 0;
  const masterClaimWarranty =
    report.onlineOtherCosts.find((c) => /claim|warranty/i.test(c.name))?.amount ?? 0;
  const masterPrs =
    report.onlineOtherCosts.find((c) => /^prs$/i.test(c.name.trim()))?.amount ?? 0;

  const useLiveNonSales = Boolean(hasLiveData1 && tallyCheck && tallyCheck.nonSalesSummary.total > 0);
  const separatedNonSalesTotal = useLiveNonSales
    ? tallyCheck!.nonSalesSummary.total
    : masterNonSalesTotal;
  const separatedMarketing = useLiveNonSales
    ? tallyCheck!.nonSalesSummary.marketing
    : masterMarketing;
  const separatedClaimWarranty = useLiveNonSales
    ? tallyCheck!.nonSalesSummary.claimWarranty
    : masterClaimWarranty;
  const separatedPrs = useLiveNonSales
    ? tallyCheck!.nonSalesSummary.prs
    : masterPrs;

  const isViewingDashboardPeriod = Boolean(
    tallyCheck?.dashboardStartDate &&
      tallyCheck?.dashboardEndDate &&
      filters?.datePreset === 'custom' &&
      filters?.startDate === tallyCheck.dashboardStartDate &&
      filters?.endDate === tallyCheck.dashboardEndDate
  );

  const granularityOptions: { id: TrendGranularity; label: string }[] = [
    { id: 'auto', label: 'Auto' },
    { id: 'day', label: isBm ? 'Hari' : 'Day' },
    { id: 'month', label: isBm ? 'Bulan' : 'Month' },
    { id: 'year', label: isBm ? 'Tahun' : 'Year' },
  ];

  const allB2BBranchesAndFranchise = [
    ...report.b2bBranchesList,
    ...report.b2bFranchiseList,
  ].sort((a, b) => b.amount - a.amount);

  return (
    <div className="space-y-6">
      {isFiltered && dateSummary && (
        <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-slate-900">
                {isBm ? 'Julat Tarikh Dipilih:' : 'Selected Date Range:'} {dateSummary.rangeLabel}
              </strong>{' '}
              —{' '}
              {hasLiveData1 && liveAnalytics
                ? isBm
                  ? `Data 1 Jualan Bersih: ${formatRM(liveAnalytics.kpis.totalRevenue, 2)} (${liveAnalytics.kpis.totalOrders} rekod jualan)`
                  : `Data 1 Net Sales: ${formatRM(liveAnalytics.kpis.totalRevenue, 2)} (${liveAnalytics.kpis.totalOrders} sales rows)`
                : isBm
                ? `Jualan 2026: ${formatRM(dateSummary.total2026, 2)} (${dateSummary.selectedMonthIndices.length} bulan sepadan)`
                : `2026 Sales: ${formatRM(dateSummary.total2026, 2)} (${dateSummary.selectedMonthIndices.length} matching months)`}
            </span>
          </div>
          {!hasLiveData1 && dateSummary.isPartialMonthRange && onConnectLiveSheets && (
            <button
              type="button"
              onClick={onConnectLiveSheets}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isBm
                  ? 'Sambung Google Sheet untuk data harian tepat →'
                  : 'Connect Google Sheet for exact daily filtering →'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Executive Period Header & Headline KPIs matching Dashboard Sales */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Primary Revenue Card */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">
              {isBm ? 'Jumlah Jualan Tempoh Semasa' : 'Current Period Total Sales'}
            </div>
            <div className="text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
              {formatRM(report.totalSales, 2)}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500 whitespace-nowrap">{report.periodLabel}</span>
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <span>
                MoM <GrowthCell pct={report.overallGrowth.total.momPct} />
              </span>
              <span>
                YoY <GrowthCell pct={report.overallGrowth.total.yoyPct} />
              </span>
            </div>
          </div>
        </div>

        {/* B2B Dealer Division */}
        <button
          type="button"
          onClick={() => onNavigateTab('b2b')}
          className="bg-white border border-slate-200/90 rounded-xl p-5 text-left hover:border-slate-300 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">{report.divisions.b2b.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {report.divisions.b2b.sharePct.toFixed(2)}%
              </span>
            </div>
            <div className="text-2xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
              {formatRM(report.divisions.b2b.amount, 2)}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{isBm ? 'Buka direktori B2B' : 'View B2B accounts'}</span>
            <span>
              MoM <GrowthCell pct={report.b2bGrowth.total.momPct} />
            </span>
          </div>
        </button>

        {/* B2C Online Division */}
        <button
          type="button"
          onClick={() => onNavigateTab('b2c')}
          className="bg-white border border-slate-200/90 rounded-xl p-5 text-left hover:border-slate-300 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">{report.divisions.b2cOnline.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {report.divisions.b2cOnline.sharePct.toFixed(2)}%
              </span>
            </div>
            <div className="text-2xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
              {formatRM(report.divisions.b2cOnline.amount, 2)}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>TikTok & Shopee</span>
            <span>
              MoM <GrowthCell pct={report.overallGrowth.summary.find((s) => s.name === 'E-Commerce')?.momPct} />
            </span>
          </div>
        </button>

        {/* B2C Offline Division */}
        <button
          type="button"
          onClick={() => onNavigateTab('workshop')}
          className="bg-white border border-slate-200/90 rounded-xl p-5 text-left hover:border-slate-300 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">{report.divisions.b2cOffline.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {report.divisions.b2cOffline.sharePct.toFixed(2)}%
              </span>
            </div>
            <div className="text-2xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
              {formatRM(report.divisions.b2cOffline.amount, 2)}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              {report.workshopAndLeads.totalCustomerVisit} {isBm ? 'pelanggan hadir' : 'customer visits'}
            </span>
            <span>
              MoM <GrowthCell pct={report.overallGrowth.summary.find((s) => s.name.includes('Workshop'))?.momPct} />
            </span>
          </div>
        </button>
      </section>

      {/* Dedicated 1-Box Full-Year 2026 Summary (Sales Keseluruhan, B2B Dealer, Online B2C, Offline B2C) */}
      <section
        aria-label={isBm ? 'Ringkasan Khas Jualan 2026' : '2026 Full-Year Sales Summary'}
        className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {isBm ? 'Ringkasan Khas Jualan 2026' : '2026 Full-Year Sales Summary'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {annual2026.sourceNote} · {isBm ? 'Sasaran Tahunan 2026:' : '2026 Annual Target:'}{' '}
              <strong className="text-slate-800 tabular-nums">
                {formatRM(annual2026.annualTarget, 0)}
              </strong>{' '}
              ({annual2026.targetAttainmentPct.toFixed(1)}%)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
              Dealer B2B ({annual2026.b2bSharePct.toFixed(1)}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" aria-hidden="true" />
              Online B2C ({annual2026.b2cOnlineSharePct.toFixed(1)}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" aria-hidden="true" />
              Offline B2C ({annual2026.b2cOfflineSharePct.toFixed(1)}%)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200/80 rounded-lg overflow-hidden">
          <div className="p-4 bg-slate-50/50">
            <div className="text-xs font-medium text-slate-500">
              {isBm ? 'Sales Keseluruhan 2026' : 'Total 2026 Sales'}
            </div>
            <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatRM(annual2026.overallSales, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              YoY vs 2025 <GrowthCell pct={annual2026.yoyGrowthPct} />
            </div>
          </div>

          <div className="p-4 bg-white">
            <div className="text-xs font-medium text-slate-500">Sales Dealer (B2B) 2026</div>
            <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatRM(annual2026.b2bSales, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {annual2026.b2bSharePct.toFixed(1)}% {isBm ? 'sumbangan 2026' : 'of 2026 total'}
            </div>
          </div>

          <div className="p-4 bg-white">
            <div className="text-xs font-medium text-slate-500">Sales Online (B2C) 2026</div>
            <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatRM(annual2026.b2cOnlineSales, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {annual2026.b2cOnlineSharePct.toFixed(1)}% {isBm ? 'sumbangan 2026' : 'of 2026 total'}
            </div>
          </div>

          <div className="p-4 bg-white">
            <div className="text-xs font-medium text-slate-500">Sales Offline (B2C) 2026</div>
            <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatRM(annual2026.b2cOfflineSales, 2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {annual2026.b2cOfflineSharePct.toFixed(1)}% {isBm ? 'sumbangan 2026' : 'of 2026 total'}
            </div>
          </div>
        </div>

        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex" aria-hidden="true">
          <div className="h-full bg-slate-900" style={{ width: `${Math.min(annual2026.b2bSharePct, 100)}%` }} />
          <div className="h-full bg-blue-600" style={{ width: `${Math.min(annual2026.b2cOnlineSharePct, 100)}%` }} />
          <div className="h-full bg-red-600" style={{ width: `${Math.min(annual2026.b2cOfflineSharePct, 100)}%` }} />
        </div>
      </section>

      {/* Non-Sales & Claim/Warranty Separation + Data 1 Reconciliation Strip */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {isBm
                  ? 'Bukan Jualan & Tuntutan (Diasingkan daripada Jumlah Jualan)'
                  : 'Non-Sales & Claims (Excluded from Total Sales)'}
              </h2>
              <p className="text-xs text-slate-500">
                {isBm
                  ? 'Rekod Claim & Warranty, Marketing dan PRS diasingkan supaya jumlah jualan tally tepat dengan sheet Dashboard Sales.'
                  : 'Claim & Warranty, Marketing, and PRS entries are separated from sales so totals reconcile with Dashboard Sales.'}
              </p>
            </div>
          </div>

          {hasLiveData1 && tallyCheck && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-600 tabular-nums">
                Data 1 Sales:{' '}
                <strong className="text-slate-900">{formatRM(tallyCheck.data1TotalSales, 2)}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-600 tabular-nums">
                {tallyCheck.dashboardTabName}:{' '}
                <strong className="text-slate-900">{formatRM(tallyCheck.dashboardTotalSales, 2)}</strong>
              </span>
              <span
                className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                  tallyCheck.isTallied ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {tallyCheck.isTallied ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBm ? 'Tally ✓' : 'Tallied ✓'}</span>
                  </>
                ) : (
                  <span>
                    {isBm ? 'Selisih' : 'Diff'}: {formatRM(tallyCheck.difference, 2)}
                  </span>
                )}
              </span>
              {!isViewingDashboardPeriod &&
                tallyCheck.dashboardStartDate &&
                tallyCheck.dashboardEndDate &&
                onApplyDashboardPeriod && (
                  <button
                    type="button"
                    onClick={onApplyDashboardPeriod}
                    className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
                  >
                    {isBm ? 'Padankan Tarikh Dashboard →' : 'Match Dashboard Dates →'}
                  </button>
                )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="border border-slate-200/80 rounded-lg px-3.5 py-2.5 bg-slate-50/50">
            <div className="text-[11px] font-medium text-slate-500">
              {isBm ? 'Jumlah Diasingkan' : 'Total Excluded'}
            </div>
            <div className="text-base font-semibold text-amber-700 mt-0.5 tabular-nums">
              {formatRM(separatedNonSalesTotal, 2)}
            </div>
          </div>
          <div className="border border-slate-200/80 rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Marketing</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5 tabular-nums">
              {formatRM(separatedMarketing, 2)}
            </div>
          </div>
          <div className="border border-slate-200/80 rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">Claim &amp; Warranty</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5 tabular-nums">
              {formatRM(separatedClaimWarranty, 2)}
            </div>
          </div>
          <div className="border border-slate-200/80 rounded-lg px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-slate-500">PRS / Others</div>
            <div className="text-base font-semibold text-slate-900 mt-0.5 tabular-nums">
              {formatRM(separatedPrs, 2)}
            </div>
          </div>
        </div>
      </section>

      {/* Live Data 1 Daily Breakdown & Trend (shown when Google Sheet Data 1 is synced) */}
      {hasLiveData1 && liveAnalytics && (
        <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isBm
                  ? 'Pecahan Harian Data 1 (Mengikut Pilihan Tarikh)'
                  : 'Data 1 Daily Sales Breakdown (Filtered Period)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isBm
                  ? 'Jualan bersih daripada tab Data 1 setelah mengasingkan Claim & Warranty, Marketing dan pesanan batal.'
                  : 'Net sales from Data 1 after excluding Claim & Warranty, Marketing, and cancelled orders.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {onGranularityChange && (
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg" role="group" aria-label="Data 1 trend granularity">
                  {granularityOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onGranularityChange(opt.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                        chartGranularity === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('products')}
                className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline whitespace-nowrap"
              >
                {isBm ? 'Semua SKU →' : 'All SKUs →'}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('transactions')}
                className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
              >
                {isBm ? 'Lihat Transaksi Data 1 →' : 'View Data 1 Ledger →'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="border border-slate-200/80 rounded-lg p-3 bg-slate-50/60">
              <div className="text-[11px] text-slate-500">
                {isBm ? 'Jualan Bersih Data 1' : 'Data 1 Net Sales'}
              </div>
              <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatRM(liveAnalytics.kpis.totalRevenue, 2)}
              </div>
            </div>
            <div className="border border-slate-200/80 rounded-lg p-3">
              <div className="text-[11px] text-slate-500">Sales Dealer (B2B)</div>
              <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatRM(liveAnalytics.byDivision.b2b, 2)}
              </div>
            </div>
            <div className="border border-slate-200/80 rounded-lg p-3">
              <div className="text-[11px] text-slate-500">Sales Online (B2C)</div>
              <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatRM(liveAnalytics.byDivision.b2cOnline, 2)}
              </div>
            </div>
            <div className="border border-slate-200/80 rounded-lg p-3">
              <div className="text-[11px] text-slate-500">Sales Offline (B2C)</div>
              <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                {formatRM(liveAnalytics.byDivision.b2cOffline, 2)}
              </div>
            </div>
            <div className="border border-slate-200/80 rounded-lg p-3">
              <div className="text-[11px] text-slate-500">
                {isBm ? 'Claim / Marketing (Asing)' : 'Claim / Mktg (Excl.)'}
              </div>
              <div className="text-base font-semibold text-amber-700 mt-1 tabular-nums">
                {formatRM(liveAnalytics.nonSales.total, 2)}
              </div>
            </div>
          </div>

          <RevenueTrendChart
            data={liveAnalytics.timeSeries}
            granularity={liveAnalytics.timeGranularity}
          />
        </section>
      )}

      {/* Annual / Selected Range 2026 Performance Summary Strip */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-center">
          <div>
            <div className="text-xs font-medium text-slate-500">
              {isFiltered
                ? isBm
                  ? `Jualan 2026 (${dateSummary?.rangeLabel})`
                  : `2026 Sales (${dateSummary?.rangeLabel})`
                : isBm
                ? 'Jumlah Jualan YTD 2026'
                : '2026 Full-Year / YTD Sales'}
            </div>
            <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatRM(displayed2026Total, 2)}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              {isFiltered
                ? isBm
                  ? `Perbandingan 2025 (${dateSummary?.rangeLabel})`
                  : `2025 Same Period`
                : isBm
                ? 'Perbandingan Tahun 2025'
                : '2025 Full-Year Sales'}
            </div>
            <div className="text-xl font-semibold text-slate-700 mt-1 tabular-nums flex items-baseline gap-2.5">
              <span>{formatRM(displayed2025Total, 2)}</span>
              <span className="text-xs">
                <GrowthCell pct={yoyComparisonPct} />
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              {isBm ? 'Sasaran Tahunan 2026' : '2026 Annual Target'}
            </div>
            <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatRM(report.annualTarget.target, 2)}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-500">
                {isFiltered
                  ? isBm
                    ? 'Sumbangan kepada Sasaran'
                    : 'Share of Annual Target'
                  : isBm
                  ? 'Pencapaian Tahunan'
                  : 'Annual Attainment'}
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {((displayed2026Total / (report.annualTarget.target || 1)) * 100).toFixed(1)}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-slate-900 rounded-full"
                style={{ width: `${ytdProgressPct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
              {isBm ? 'Baki sasaran:' : 'Remaining YTD:'}{' '}
              {formatRM(Math.max(report.annualTarget.target - displayed2026Total, 0), 0)}
            </div>
          </div>
        </div>
      </section>

      {/* 2026 vs 2025 Monthly Revenue Chart / Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Trend Jualan Bulanan: 2026 vs 2025' : 'Monthly Sales Trend: 2026 vs 2025'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFiltered
                ? isBm
                  ? `Menyerlahkan bulan dalam julat ${dateSummary?.rangeLabel}`
                  : `Highlighting months inside ${dateSummary?.rangeLabel}`
                : isBm
                ? 'Perbandingan prestasi jualan keseluruhan merentasi 12 bulan'
                : 'Overall monthly sales revenue comparison across all 12 months'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group">
            <button
              type="button"
              onClick={() => setChartView('chart')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                chartView === 'chart' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isBm ? 'Graf' : 'Chart'}
            </button>
            <button
              type="button"
              onClick={() => setChartView('table')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                chartView === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isBm ? 'Jadual' : 'Table'}
            </button>
          </div>
        </div>

        {chartView === 'chart' ? (
          <YearComparisonChart
            monthly2026={report.monthly2026}
            monthly2025={report.monthly2025}
            activeMonthIndices={isFiltered ? dateSummary?.selectedMonthIndices : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left py-2.5 font-medium">{isBm ? 'Bulan' : 'Month'}</th>
                  <th className="text-right py-2.5 font-medium">2026 (RM)</th>
                  <th className="text-right py-2.5 font-medium">2026 %</th>
                  <th className="text-right py-2.5 font-medium">2025 (RM)</th>
                  <th className="text-right py-2.5 font-medium">YoY</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.monthly2026.map((m26, idx) => {
                  if (selectedSet && !selectedSet.has(idx)) return null;
                  const m25 = report.monthly2025[idx];
                  const yoy =
                    m25 && m25.amount > 0 ? ((m26.amount - m25.amount) / m25.amount) * 100 : null;
                  return (
                    <tr key={m26.month} className="hover:bg-slate-50/70">
                      <td className="py-2 font-medium text-slate-900">{m26.shortMonth}</td>
                      <td className="py-2 text-right font-medium text-slate-900 tabular-nums">
                        {formatRM(m26.amount, 2)}
                      </td>
                      <td className="py-2 text-right text-slate-500 tabular-nums">{m26.sharePct}%</td>
                      <td className="py-2 text-right text-slate-600 tabular-nums">
                        {m25 ? formatRM(m25.amount, 2) : '—'}
                      </td>
                      <td className="py-2 text-right">
                        <GrowthCell pct={yoy} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold text-slate-900">
                  <td className="py-2.5">
                    {isFiltered ? `Total (${dateSummary?.rangeLabel})` : 'Total'}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{formatRM(displayed2026Total, 2)}</td>
                  <td className="py-2.5 text-right tabular-nums">
                    {isFiltered
                      ? `${((displayed2026Total / (report.monthly2026Total || 1)) * 100).toFixed(1)}%`
                      : '100%'}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{formatRM(displayed2025Total, 2)}</td>
                  <td className="py-2.5 text-right">
                    <GrowthCell pct={yoyComparisonPct} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Head of Sales Visuals & Command Insights */}
      <section className="space-y-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isBm
                  ? 'Campuran Jualan Bulanan Mengikut Bahagian (2026)'
                  : '2026 Monthly Sales Mix by Division'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isBm
                  ? 'Visual susunan jualan B2B Dealer, B2C Online dan B2C Offline sepanjang tahun 2026'
                  : 'Stacked monthly contribution of B2B Dealer, B2C Online, and B2C Offline across 2026'}
              </p>
            </div>
          </div>
          <DivisionMonthlyStackedChart data={annual2026.divisionMonthly2026} isBm={isBm} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Dealer Activation Health */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isBm ? 'Kesihatan Pengaktifan Dealer' : 'Dealer Activation Health'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {annual2026.dealerActivation.activeDealers} / {annual2026.dealerActivation.totalDealers}{' '}
                  {isBm ? 'dealer aktif' : 'active dealers'} ·{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {annual2026.dealerActivation.activeRatePct.toFixed(1)}%
                  </strong>
                </p>
              </div>
              <span className="text-xs font-medium text-red-600 tabular-nums whitespace-nowrap">
                {annual2026.dealerActivation.inactiveDealers} {isBm ? 'dorman' : 'dormant'}
              </span>
            </div>

            <div className="space-y-3">
              {report.activeDealerTeams.map((team) => {
                const barW = Math.min(Math.max(team.activeRatePct, 0), 100);
                return (
                  <div key={team.team} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-slate-800 truncate">{team.team}</span>
                      <span className="text-slate-600 shrink-0">
                        {team.activeDealers}/{team.dealers} ({team.activeRatePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          team.activeRatePct >= 25 ? 'bg-emerald-600' : 'bg-slate-900'
                        }`}
                        style={{ width: `${barW}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>{isBm ? 'Baki sasaran dealer:' : 'Dealer balance target:'}</span>
              <strong className="text-slate-900">
                {formatRM(annual2026.dealerActivation.balanceTarget, 0)}
              </strong>
            </div>
          </div>

          {/* 2. Target Pace & Concentration Risk */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {isBm ? 'Larian Sasaran & Risiko Tumpuan' : 'Target Run-Rate & Concentration Risk'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isBm
                  ? 'Petunjuk operasi utama untuk Ketua Jabatan Jualan'
                  : 'Key executive pacing & dependency metrics for Head of Sales'}
              </p>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  {isBm ? 'Purata Jualan Bulanan (Run-Rate)' : 'Monthly Avg Run-Rate (2026)'}
                </span>
                <strong className="text-slate-900 tabular-nums">
                  {formatRM(annual2026.monthlyRunRate, 0)} / {isBm ? 'bln' : 'mo'}
                </strong>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  {isBm ? 'Jurang Ke Sasaran Tahunan' : 'Remaining to Annual Target'}
                </span>
                <strong className="text-red-600 tabular-nums">
                  {formatRM(annual2026.targetRemaining, 0)}
                </strong>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  {isBm ? 'Tumpuan Top 5 Akaun B2B' : 'Top 5 B2B Account Share'}
                </span>
                <strong className="text-slate-900 tabular-nums">
                  {annual2026.concentrationInsights.top5B2BSharePct.toFixed(1)}%
                </strong>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  {isBm ? 'Dominasi Saluran Online:' : 'Top Online Channel:'}{' '}
                  {annual2026.concentrationInsights.topPlatformName}
                </span>
                <strong className="text-slate-900 tabular-nums">
                  {annual2026.concentrationInsights.topPlatformSharePct.toFixed(1)}%
                </strong>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">
                  {isBm ? 'Sasaran Harian Pasukan B2B' : 'Daily Team Pace Needed'}
                </span>
                <strong className="text-slate-900 tabular-nums">
                  {formatRM(annual2026.dealerActivation.targetPerDay, 0)} / {isBm ? 'hari' : 'day'}
                </strong>
              </div>
            </div>
          </div>

          {/* 3. Current Period Staff Target Attainment Visual */}
          <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isBm ? 'Visual Sasaran Staf Semasa' : 'Current Staff Target Attainment'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {latestMonthlyTargets?.monthLabel ?? report.periodLabel} ·{' '}
                  <strong className="text-slate-900 tabular-nums">
                    {latestMonthlyTargets ? `${latestMonthlyTargets.totalAchievePct.toFixed(1)}%` : '—'}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('sales-target')}
                className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
              >
                {isBm ? 'Semua Staf →' : 'All Staff →'}
              </button>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {(latestMonthlyTargets?.rows ?? [])
                .slice()
                .sort((a, b) => b.achievePct - a.achievePct)
                .map((row) => {
                  const w = Math.min(Math.max(row.achievePct, 0), 100);
                  return (
                    <div key={row.staffName} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-800 font-medium truncate">{row.staffName}</span>
                        <span className="text-slate-600 tabular-nums shrink-0">
                          {formatCompactRM(row.achievement)} / {formatCompactRM(row.target)} ·{' '}
                          <strong
                            className={
                              row.achievePct >= 100
                                ? 'text-emerald-700'
                                : row.achievePct >= 80
                                ? 'text-slate-900'
                                : 'text-red-600'
                            }
                          >
                            {row.achievePct.toFixed(0)}%
                          </strong>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            row.achievePct >= 100
                              ? 'bg-emerald-600'
                              : row.achievePct >= 80
                              ? 'bg-slate-900'
                              : 'bg-red-600'
                          }`}
                          style={{ width: `${w}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </section>

      {/* Overall Growth Summary Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Prestasi Pertumbuhan Mengikut Saluran (MoM & YoY)' : 'Overall Sales Growth by Channel (MoM & YoY)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{report.periodLabel}</p>
          </div>
        </div>
        <GrowthComparisonTable rows={report.overallGrowth.summary} total={report.overallGrowth.total} isBm={isBm} />
      </section>

      {/* Complete 3-Column Breakdown matching Dashboard Sales */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* B2B Categories, Branches & Franchise */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {isBm ? 'Segmen, Cawangan & Francais (B2B)' : 'Segments, Branches & Franchise (B2B)'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('b2b')}
              className="text-xs font-medium text-red-600 hover:underline"
            >
              {isBm ? 'Semua Akaun →' : 'All Accounts →'}
            </button>
          </div>

          {report.b2bCategories.length > 0 && (
            <div className="space-y-1.5 pb-3 border-b border-slate-200">
              <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                {isBm ? 'Kategori B2B' : 'B2B Categories'}
              </div>
              {report.b2bCategories.map((cat) => (
                <div key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 font-medium">{cat.name}</span>
                  <div className="flex items-center gap-3 tabular-nums shrink-0">
                    {cat.sharePct !== null && (
                      <span className="text-slate-400">{cat.sharePct.toFixed(0)}%</span>
                    )}
                    <span className="font-semibold text-slate-900">{formatRM(cat.amount, 2)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-1">
              {isBm ? 'Semua Cawangan & Francais' : 'All Branches & Franchise'} ({allB2BBranchesAndFranchise.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto pr-1">
              {allB2BBranchesAndFranchise.map((item) => (
                <div key={item.name} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 truncate" title={item.name}>
                    {item.name}
                  </span>
                  <span className="font-medium text-slate-900 tabular-nums shrink-0">
                    {formatRM(item.amount, 2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* E-Commerce Platforms & Separated Non-Sales */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {isBm ? 'Platform E-Dagang & Bukan Jualan' : 'E-Commerce Platforms & Non-Sales'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('b2c')}
              className="text-xs font-medium text-red-600 hover:underline"
            >
              {isBm ? 'Analisis →' : 'Analysis →'}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {report.onlinePlatforms.map((p) => (
              <div key={p.name} className="py-2 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-700">{p.name}</span>
                <div className="flex items-center gap-3 tabular-nums shrink-0">
                  {p.sharePct !== null && (
                    <span className="text-slate-400">{p.sharePct.toFixed(0)}%</span>
                  )}
                  <span className="font-medium text-slate-900">{formatRM(p.amount, 2)}</span>
                </div>
              </div>
            ))}
          </div>
          {report.onlineOtherCosts.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-amber-700 uppercase tracking-wide">
                <span>
                  {isBm
                    ? 'Bukan Jualan / Tuntutan (Dikecualikan)'
                    : 'Non-Sales / Claims (Excluded)'}
                </span>
                <span className="tabular-nums">{formatRM(masterNonSalesTotal, 2)}</span>
              </div>
              {report.onlineOtherCosts.map((c) => (
                <div key={c.name} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">{c.name}</span>
                  <span className="text-slate-800 tabular-nums">{formatRM(c.amount, 2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* All Current Period Staff Leaders (B2B + B2C Online + B2C Offline) */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {isBm ? 'Jualan Staf Semasa' : 'Current Period Staff Leaders'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('sales-target')}
              className="text-xs font-medium text-red-600 hover:underline"
            >
              {isBm ? 'Semua Staf →' : 'All Staff →'}
            </button>
          </div>
          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {report.b2bStaffBreakdown.some((s) => s.amount > 0) && (
              <div>
                <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-1">
                  B2B Account Reps
                </div>
                <div className="divide-y divide-slate-100">
                  {report.b2bStaffBreakdown
                    .filter((s) => s.amount > 0)
                    .sort((a, b) => b.amount - a.amount)
                    .map((s) => (
                      <div key={s.name} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 truncate">{s.name}</span>
                        <span className="font-medium text-slate-900 tabular-nums shrink-0">
                          {formatRM(s.amount, 2)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200">
              <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-1">
                B2C Online Top Reps
              </div>
              <div className="divide-y divide-slate-100">
                {report.onlineStaffBreakdown
                  .filter((s) => s.amount > 0)
                  .sort((a, b) => b.amount - a.amount)
                  .map((s) => (
                    <div key={s.name} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 truncate">{s.name}</span>
                      <span className="font-medium text-slate-900 tabular-nums shrink-0">
                        {formatRM(s.amount, 2)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-1">
                Workshop Retail (B2C Offline)
              </div>
              <div className="divide-y divide-slate-100">
                {report.offlineStaffBreakdown
                  .filter((s) => s.amount > 0)
                  .map((s) => (
                    <div key={s.name} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 truncate">{s.name}</span>
                      <span className="font-medium text-slate-900 tabular-nums shrink-0">
                        {formatRM(s.amount, 2)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function GrowthComparisonTable({
  rows,
  total,
  isBm,
}: {
  rows: GrowthComparisonRow[];
  total?: GrowthComparisonRow;
  isBm: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="text-left py-2.5 pr-4 font-medium">{isBm ? 'Kategori' : 'Category'}</th>
            <th className="text-right py-2.5 px-3 font-medium">
              {isBm ? 'Jualan Semasa' : 'Current Sales'}
            </th>
            <th className="text-right py-2.5 px-3 font-medium">
              {isBm ? 'Bulan Lepas' : 'Last Month'}
            </th>
            <th className="text-right py-2.5 px-3 font-medium">MoM %</th>
            <th className="text-right py-2.5 px-3 font-medium">
              {isBm ? 'Tahun Lepas (Bulan Sama)' : 'Last Year Same Mo.'}
            </th>
            <th className="text-right py-2.5 pl-3 font-medium">YoY %</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.name} className="hover:bg-slate-50/70">
              <td className="py-2.5 pr-4 font-medium text-slate-900">{row.name}</td>
              <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                {formatRM(row.currentSales, 2)}
              </td>
              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                {formatRM(row.lastMonthSales, 2)}
              </td>
              <td className="py-2.5 px-3 text-right">
                <GrowthCell pct={row.momPct} />
              </td>
              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                {formatRM(row.lastYearSameMonthSales, 2)}
              </td>
              <td className="py-2.5 pl-3 text-right">
                <GrowthCell pct={row.yoyPct} />
              </td>
            </tr>
          ))}
        </tbody>
        {total && (
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold text-slate-900 bg-slate-50/50">
              <td className="py-2.5 pr-4">{total.name}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">{formatRM(total.currentSales, 2)}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">{formatRM(total.lastMonthSales, 2)}</td>
              <td className="py-2.5 px-3 text-right">
                <GrowthCell pct={total.momPct} />
              </td>
              <td className="py-2.5 px-3 text-right tabular-nums">
                {formatRM(total.lastYearSameMonthSales, 2)}
              </td>
              <td className="py-2.5 pl-3 text-right">
                <GrowthCell pct={total.yoyPct} />
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

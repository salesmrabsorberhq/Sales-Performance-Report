import { ArrowDownRight, ArrowUpRight, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { DashboardFilters, Language, SalesAnalyticsResult } from '../types/sales';
import type { DashboardTallyCheck } from '../utils/salesAnalytics';
import { formatPct, formatRM, getCopy } from '../utils/i18n';
import { HorizontalBarList, RevenueTrendChart } from './Charts';

export type TrendGranularity = 'auto' | 'day' | 'month' | 'year';

interface OverviewViewProps {
  analytics: SalesAnalyticsResult;
  filters: DashboardFilters;
  lang: Language;
  granularity?: TrendGranularity;
  tallyCheck?: DashboardTallyCheck | null;
  onGranularityChange?: (g: TrendGranularity) => void;
  onApplyDashboardPeriod?: () => void;
  onFilterChange: (patch: Partial<DashboardFilters>) => void;
  onNavigateTab: (tab: 'products' | 'transactions' | 'sheet') => void;
  onResetFilters: () => void;
}

export function OverviewView({
  analytics,
  filters,
  lang,
  granularity = 'auto',
  tallyCheck,
  onGranularityChange,
  onApplyDashboardPeriod,
  onFilterChange,
  onNavigateTab,
  onResetFilters,
}: OverviewViewProps) {
  const t = getCopy(lang);
  const { kpis } = analytics;
  const isBm = lang === 'bm';
  const isViewingDashboardPeriod = Boolean(
    tallyCheck?.dashboardStartDate &&
      tallyCheck?.dashboardEndDate &&
      filters.datePreset === 'custom' &&
      filters.startDate === tallyCheck.dashboardStartDate &&
      filters.endDate === tallyCheck.dashboardEndDate
  );

  if (kpis.totalOrders === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h3 className="text-lg font-semibold text-slate-900">{t.emptyTitle}</h3>
        <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">{t.emptyDesc}</p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onResetFilters}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {t.resetFilters}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('sheet')}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
          >
            {t.importSheetBtn}
          </button>
        </div>
      </div>
    );
  }

  const granularityOptions: { id: TrendGranularity; label: string }[] = [
    { id: 'auto', label: 'Auto' },
    { id: 'day', label: lang === 'bm' ? 'Hari' : 'Day' },
    { id: 'month', label: lang === 'bm' ? 'Bulan' : 'Month' },
    { id: 'year', label: lang === 'bm' ? 'Tahun' : 'Year' },
  ];

  return (
    <div className="space-y-6">
      {tallyCheck && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-600">
            <span className="font-semibold text-slate-900">
              {isBm ? 'Sumber Overview: Data 1' : 'Overview Source: Data 1'}
            </span>
            <span className="tabular-nums">
              Data 1 ({tallyCheck.dashboardPeriodLabel}):{' '}
              <strong className="text-slate-900 font-mono">
                {formatRM(tallyCheck.data1TotalSales, 2)}
              </strong>
            </span>
            <span className="tabular-nums">
              {tallyCheck.dashboardTabName}:{' '}
              <strong className="text-slate-900 font-mono">
                {formatRM(tallyCheck.dashboardTotalSales, 2)}
              </strong>
            </span>
            <span
              className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                tallyCheck.isTallied ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {tallyCheck.isTallied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBm ? 'Tally' : 'Tallied'}</span>
                </>
              ) : (
                <span>
                  {isBm ? 'Selisih' : 'Diff'}: {formatRM(tallyCheck.difference, 2)}
                </span>
              )}
            </span>
          </div>

          {!isViewingDashboardPeriod &&
            tallyCheck.dashboardStartDate &&
            tallyCheck.dashboardEndDate &&
            onApplyDashboardPeriod && (
              <button
                type="button"
                onClick={onApplyDashboardPeriod}
                className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap"
              >
                {isBm ? 'Paparkan Tempoh Dashboard Sales →' : 'Match Dashboard Sales Dates →'}
              </button>
            )}
        </div>
      )}

      {/* 4-Column Executive Sales KPI Strip */}
      <section aria-label="Key Performance Indicators" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">{t.kpiRevenue}</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
            {formatRM(kpis.totalRevenue, 2)}
          </div>
          <div className="mt-2 text-xs flex items-center gap-1.5">
            {kpis.revenueDeltaPct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-mono tabular-nums font-medium ${
                  kpis.revenueDeltaPct >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {kpis.revenueDeltaPct >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {kpis.revenueDeltaPct >= 0 ? '+' : ''}
                {kpis.revenueDeltaPct.toFixed(1)}% {lang === 'bm' ? 'drp tempoh lepas' : 'vs prev'}
              </span>
            ) : (
              <span className="text-slate-500 font-mono tabular-nums">
                {kpis.completedOrders} {lang === 'bm' ? 'pesanan selesai' : 'completed orders'}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">{t.kpiTarget}</div>
          <div className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
            {formatPct(kpis.targetAttainmentPct)}
          </div>
          <div className="mt-2.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                kpis.targetAttainmentPct >= 100
                  ? 'bg-emerald-600'
                  : kpis.targetAttainmentPct >= 75
                  ? 'bg-slate-900'
                  : 'bg-amber-600'
              }`}
              style={{ width: `${Math.min(kpis.targetAttainmentPct, 100)}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            {lang === 'bm' ? 'Sasaran' : 'Target'} {formatRM(kpis.activeTarget, 0)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">{t.kpiOrders}</div>
          <div className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
            {kpis.totalUnits.toLocaleString('en-MY')}{' '}
            <span className="text-sm font-normal text-slate-500">unit</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
            {kpis.completedOrders} {lang === 'bm' ? 'dibayar' : 'paid'} · {kpis.cancelledOrders}{' '}
            {lang === 'bm' ? 'batal' : 'cancelled'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">{t.kpiAov}</div>
          <div className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
            {formatRM(kpis.avgOrderValue, 0)}
          </div>
          <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
            {t.pendingValue}: {formatRM(kpis.pendingRevenue, 0)}
          </div>
        </div>
      </section>

      {/* Main Analytics Row: Revenue Trend (8 cols) + Channel Mix (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{t.revenueTrend}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bm'
                  ? `${
                      analytics.timeGranularity === 'year'
                        ? 'Ringkasan tahunan'
                        : analytics.timeGranularity === 'month'
                        ? 'Ringkasan bulanan'
                        : 'Pecahan harian'
                    } · Tidak termasuk pesanan batal & pulangan`
                  : `${
                      analytics.timeGranularity === 'year'
                        ? 'Yearly aggregation'
                        : analytics.timeGranularity === 'month'
                        ? 'Monthly aggregation'
                        : 'Daily breakdown'
                    } · Excludes cancelled & refunded orders`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {onGranularityChange && (
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg" role="group" aria-label="Trend granularity">
                  {granularityOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onGranularityChange(opt.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                        granularity === opt.id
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
                onClick={() => onNavigateTab('transactions')}
                className="text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap shrink-0"
              >
                {lang === 'bm' ? 'Lihat Rekod →' : 'View Ledger →'}
              </button>
            </div>
          </div>
          <RevenueTrendChart
            data={analytics.timeSeries}
            granularity={analytics.timeGranularity}
          />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-slate-900">{t.channelMix}</h2>
              {filters.channel !== 'all' && (
                <button
                  type="button"
                  onClick={() => onFilterChange({ channel: 'all' })}
                  className="text-xs text-red-600 hover:underline whitespace-nowrap"
                >
                  {lang === 'bm' ? 'Padam penapis' : 'Clear filter'}
                </button>
              )}
            </div>
            <HorizontalBarList
              items={analytics.byChannel}
              emptyText={lang === 'bm' ? 'Tiada rekod saluran' : 'No channel records'}
              onSelect={(name) => onFilterChange({ channel: name })}
              activeName={filters.channel}
            />
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-slate-500">{t.pendingValue}</div>
              <div className="mt-0.5 font-mono font-semibold text-amber-700 tabular-nums">
                {formatRM(kpis.pendingRevenue, 0)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">{t.cancelledValue}</div>
              <div className="mt-0.5 font-mono font-semibold text-red-600 tabular-nums">
                {formatRM(kpis.cancelledRevenue, 0)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Row: Branch Performance + Top Categories & Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold text-slate-900">{t.branchPerf}</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap shrink-0"
            >
              {lang === 'bm' ? 'Lihat Transaksi →' : 'View Transactions →'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                  <th className="text-left py-2.5 pr-3">
                    {lang === 'bm' ? 'Cawangan' : 'Branch / Outlet'}
                  </th>
                  <th className="text-right py-2.5 px-3">
                    {lang === 'bm' ? 'Pesanan' : 'Orders'}
                  </th>
                  <th className="text-right py-2.5 px-3">
                    {lang === 'bm' ? 'Jualan' : 'Revenue'}
                  </th>
                  <th className="text-right py-2.5 pl-3">
                    {lang === 'bm' ? 'Sasaran' : 'Target'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.byBranch.map((b) => (
                  <tr key={b.name} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() =>
                          onFilterChange({ branch: filters.branch === b.name ? 'all' : b.name })
                        }
                        className={`text-left hover:text-red-600 ${
                          filters.branch === b.name ? 'text-red-600 font-semibold' : ''
                        }`}
                      >
                        {b.name}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {b.orders}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatRM(b.revenue, 2)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums">
                      {b.attainmentPct !== null ? (
                        <span
                          className={
                            b.attainmentPct >= 100
                              ? 'text-emerald-700 font-medium'
                              : b.attainmentPct >= 75
                              ? 'text-slate-700'
                              : 'text-amber-700'
                          }
                        >
                          {b.attainmentPct.toFixed(0)}%
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">{t.executiveNotes}</h2>
          <div className="space-y-3">
            {analytics.insights.map((ins) => (
              <div
                key={ins.id}
                className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-start gap-3"
              >
                {ins.tone === 'positive' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                ) : ins.tone === 'warning' ? (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    {lang === 'bm' ? ins.titleBm : ins.titleEn}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {lang === 'bm' ? ins.detailBm : ins.detailEn}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Row: Top Products + Salesperson Leaderboard */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold text-slate-900">{t.topProducts}</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('products')}
              className="text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap shrink-0"
            >
              {lang === 'bm' ? `Semua SKU (${analytics.byProduct.length}) →` : `All SKUs (${analytics.byProduct.length}) →`}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                  <th className="text-left py-2.5 pr-3">{lang === 'bm' ? 'Produk / SKU' : 'Product / SKU'}</th>
                  <th className="text-left py-2.5 px-2">{lang === 'bm' ? 'Kategori' : 'Category'}</th>
                  <th className="text-right py-2.5 px-2">{lang === 'bm' ? 'Unit' : 'Units'}</th>
                  <th className="text-right py-2.5 pl-3">{lang === 'bm' ? 'Jualan' : 'Revenue'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.byProduct.slice(0, 6).map((p) => (
                  <tr key={p.name} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 max-w-[260px] truncate" title={p.name}>
                      {p.name}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-slate-500 whitespace-nowrap">{p.category}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                      {p.units}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatRM(p.revenue, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold text-slate-900">{t.teamLeaderboard}</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions')}
              className="text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap shrink-0"
            >
              {lang === 'bm' ? 'Semua Transaksi →' : 'All Transactions →'}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {analytics.bySalesperson.slice(0, 6).map((rep, idx) => (
              <div key={rep.name} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        onFilterChange({
                          salesperson: filters.salesperson === rep.name ? 'all' : rep.name,
                        })
                      }
                      className={`text-sm font-medium truncate block hover:text-red-600 ${
                        filters.salesperson === rep.name ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      {rep.name}
                    </button>
                    <div className="text-xs text-slate-500 truncate">
                      {rep.primaryBranch} · {rep.orders}{' '}
                      {lang === 'bm' ? 'pesanan' : rep.orders === 1 ? 'order' : 'orders'}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                    {formatRM(rep.revenue, 0)}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500">
                    {rep.attainmentPct !== null
                      ? `${rep.attainmentPct.toFixed(0)}% ${lang === 'bm' ? 'drp sasaran' : 'of quota'}`
                      : `${rep.sharePct.toFixed(1)}% ${lang === 'bm' ? 'bahagian' : 'share'}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

import { useState } from 'react';
import type { Language } from '../types/sales';
import type { MasterSalesReport } from '../types/masterReport';
import type { MasterDateRangeSummary } from '../utils/masterDateFilter';
import { formatCompactRM, formatRM } from '../utils/i18n';
import { MultiSeriesLineChart } from './MasterCharts';
import { GrowthCell, GrowthComparisonTable } from './MasterOverviewView';

interface MasterB2CViewProps {
  report: MasterSalesReport;
  lang: Language;
  dateSummary?: MasterDateRangeSummary;
}

type MarketplaceMetric = 'sales' | 'orders' | 'cr';

export function MasterB2CView({ report, lang, dateSummary }: MasterB2CViewProps) {
  const isBm = lang === 'bm';
  const [mktMetric, setMktMetric] = useState<MarketplaceMetric>('sales');
  const [retailMetric, setRetailMetric] = useState<'sales' | 'qty'>('sales');
  const isFiltered = Boolean(dateSummary?.isFiltered);
  const selectedSet = isFiltered ? new Set(dateSummary!.selectedMonthIndices) : null;

  const activeMktSeries =
    mktMetric === 'sales'
      ? report.marketplace.monthlySales
      : mktMetric === 'orders'
      ? report.marketplace.monthlyOrders
      : report.marketplace.monthlyCR;

  const formatMktVal = (v: number) => {
    if (mktMetric === 'sales') return formatRM(v, 0);
    if (mktMetric === 'orders') return v.toLocaleString('en-MY');
    return `${v.toFixed(1)}%`;
  };

  const formatMktAxis = (v: number) => {
    if (mktMetric === 'sales') return formatCompactRM(v);
    if (mktMetric === 'orders') return String(Math.round(v));
    return `${Math.round(v)}%`;
  };

  const activeRetailSeries =
    retailMetric === 'sales' ? report.retailOffline.monthlySales : report.retailOffline.monthlyQty;

  const marketplaceCards = isFiltered
    ? dateSummary!.marketplaceByPlatform.map((m) => ({
        platform: m.platform,
        salesRM: m.salesRM,
        subLabel: isBm ? 'Purata / bln' : 'Avg / mo',
        subValue: formatRM(m.avgMonthlySales, 0),
        periodTag: dateSummary!.rangeLabel,
      }))
    : report.marketplace.periodSummary.map((p) => ({
        platform: p.platform,
        salesRM: p.salesRM,
        subLabel: isBm ? 'Purata / bln' : 'Avg / mo',
        subValue: formatRM(p.avTotalSalesYear, 0),
        periodTag: null as string | null,
      }));

  return (
    <div className="space-y-6">
      {/* Marketplace Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {marketplaceCards.map((p) => (
          <div key={p.platform} className="bg-white border border-slate-200/90 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-500">{p.platform}</div>
              {p.periodTag && (
                <span className="text-[11px] text-slate-400 tabular-nums">{p.periodTag}</span>
              )}
            </div>
            <div className="text-2xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
              {formatRM(p.salesRM, 2)}
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>{p.subLabel}</span>
              <span className="font-medium text-slate-800">{p.subValue}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Marketplace 2026 Monthly Chart & Matrix */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Analisis Marketplace B2C (2026)' : 'B2C Marketplace Analysis (Jan–Dec 2026)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBm
                ? 'Prestasi jualan bulanan, kuantiti pesanan, dan kadar penukaran (CR %)'
                : 'Monthly sales revenue, order quantity, and conversion rate across platforms'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group">
            <button
              type="button"
              onClick={() => setMktMetric('sales')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                mktMetric === 'sales' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isBm ? 'Jualan (RM)' : 'Sales (RM)'}
            </button>
            <button
              type="button"
              onClick={() => setMktMetric('orders')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                mktMetric === 'orders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isBm ? 'Pesanan' : 'Orders Qty'}
            </button>
            <button
              type="button"
              onClick={() => setMktMetric('cr')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                mktMetric === 'cr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              CR %
            </button>
          </div>
        </div>

        <MultiSeriesLineChart
          series={activeMktSeries}
          months={report.staffTrends.months}
          formatValue={formatMktVal}
          formatAxis={formatMktAxis}
        />

        <div className="overflow-x-auto pt-2 border-t border-slate-100">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-2 pr-2 font-medium">Platform</th>
                {report.staffTrends.months.map((m, idx) => (
                  <th
                    key={m}
                    className={`text-right py-2 px-1.5 font-medium ${
                      selectedSet && selectedSet.has(idx) ? 'text-slate-900 bg-slate-50' : ''
                    }`}
                  >
                    {m}
                  </th>
                ))}
                <th className="text-right py-2 px-1.5 font-medium whitespace-nowrap">
                  {mktMetric === 'sales' ? 'Total (RM)' : 'Total'}
                </th>
                <th className="text-right py-2 pl-1.5 font-medium whitespace-nowrap">
                  {mktMetric === 'sales' ? 'Avg (RM)' : 'Avg'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeMktSeries.map((row) => {
                const selectedIndices = dateSummary?.selectedMonthIndices ?? Array.from({ length: 12 }, (_, i) => i);
                const scopedVals = isFiltered ? selectedIndices.map((idx) => row.months[idx] ?? 0) : row.months;
                const scopedTotal = scopedVals.reduce((s, v) => s + v, 0);
                const nonZeroCr = scopedVals.filter((v) => v > 0);
                const scopedAvg =
                  mktMetric === 'cr'
                    ? nonZeroCr.length > 0
                      ? nonZeroCr.reduce((s, v) => s + v, 0) / nonZeroCr.length
                      : 0
                    : scopedVals.length > 0
                    ? scopedTotal / scopedVals.length
                    : 0;
                return (
                  <tr key={row.name} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">{row.name}</td>
                    {row.months.map((v, idx) => (
                      <td
                        key={idx}
                        className={`py-2 px-1.5 text-right tabular-nums whitespace-nowrap ${
                          selectedSet
                            ? selectedSet.has(idx)
                              ? 'text-slate-900 font-medium bg-slate-50'
                              : 'text-slate-400'
                            : 'text-slate-600'
                        }`}
                      >
                        {mktMetric === 'sales'
                          ? v.toLocaleString('en-MY', { maximumFractionDigits: 0 })
                          : mktMetric === 'orders'
                          ? v.toLocaleString('en-MY')
                          : `${v.toFixed(1)}%`}
                      </td>
                    ))}
                    <td className="py-2 px-1.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {mktMetric === 'cr'
                        ? '—'
                        : (isFiltered ? scopedTotal : row.total).toLocaleString('en-MY', {
                            maximumFractionDigits: 0,
                          })}
                    </td>
                    <td className="py-2 pl-1.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                      {mktMetric === 'cr'
                        ? `${(isFiltered ? scopedAvg : row.average).toFixed(1)}%`
                        : (isFiltered ? scopedAvg : row.average).toLocaleString('en-MY', {
                            maximumFractionDigits: 0,
                          })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Marketplace Period Performance Summary Table */}
      {report.marketplace.periodSummary.length > 0 && (
        <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Ringkasan Prestasi Tempoh Marketplace' : 'Marketplace Period Performance Summary'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{report.periodLabel}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left py-2.5 pr-3 font-medium">Platform</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">{isBm ? 'Jualan (RM)' : 'Sales (RM)'}</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">{isBm ? 'Pesanan' : 'Orders'}</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">{isBm ? 'Selesai' : 'Completed'}</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">{isBm ? 'Batal' : 'Canceled'}</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">Cancel %</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">CR %</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">Ad Spend</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">CPA</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">ROAS</th>
                  <th className="text-right py-2.5 pl-2.5 font-medium">{isBm ? 'Purata / Pesanan' : 'Avg / Order'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.marketplace.periodSummary.map((row) => (
                  <tr key={row.platform} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 whitespace-nowrap">{row.platform}</td>
                    <td className="py-2.5 px-2.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRM(row.salesRM, 2)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700 tabular-nums">
                      {row.totalOrders.toLocaleString('en-MY')}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700 tabular-nums">
                      {row.totalCompleted.toLocaleString('en-MY')}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700 tabular-nums">
                      {row.totalCanceled.toLocaleString('en-MY')}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-600 tabular-nums">
                      {row.canceledPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-600 tabular-nums">
                      {row.crPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                      {formatRM(row.adSpend, 2)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                      {formatRM(row.cpa, 2)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-700 tabular-nums">
                      {row.roas.toFixed(2)}x
                    </td>
                    <td className="py-2.5 pl-2.5 text-right text-slate-700 tabular-nums whitespace-nowrap">
                      {formatRM(row.avSalesPerOrder, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* All E-Commerce Channels Growth Table */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          {isBm ? 'Pertumbuhan Saluran E-Dagang (Tempoh Semasa)' : 'E-Commerce Channel Growth (MoM & YoY)'}
        </h2>
        <GrowthComparisonTable rows={report.overallGrowth.ecommerce} isBm={isBm} />
      </section>

      {/* Retail Offline Analysis (B2C Workshop) */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Analisis Jualan Runcit Luar Talian (B2C Offline)' : 'B2C Retail Offline Sales Analysis'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBm
                ? 'Metrik penukaran leads, AOV, dan trend jualan wakil jualan bengkel'
                : 'Representative conversion rate, leads, average order value, and 2026 monthly trend'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group">
            <button
              type="button"
              onClick={() => setRetailMetric('sales')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                retailMetric === 'sales' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isBm ? 'Jualan (RM)' : 'Sales (RM)'}
            </button>
            <button
              type="button"
              onClick={() => setRetailMetric('qty')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                retailMetric === 'qty' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isBm ? 'Unit Terjual' : 'Qty Sold'}
            </button>
          </div>
        </div>

        {/* Rep Conversion Summary Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-2.5 pr-4 font-medium">{isBm ? 'Wakil Jualan' : 'Sales Rep'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Jualan (RM)' : 'Sales (RM)'}</th>
                <th className="text-right py-2.5 px-3 font-medium">Leads</th>
                <th className="text-right py-2.5 px-3 font-medium">Converted</th>
                <th className="text-right py-2.5 px-3 font-medium">Non-Conv. %</th>
                <th className="text-right py-2.5 px-3 font-medium">ASV (RM)</th>
                <th className="text-right py-2.5 px-3 font-medium">AOV (RM)</th>
                <th className="text-right py-2.5 pl-3 font-medium">AQV (Qty)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.retailOffline.repConversion.map((rep) => (
                <tr key={rep.salesRep} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{rep.salesRep}</td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                    {formatRM(rep.salesRM, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{rep.totalLeads}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{rep.totalConversion}</td>
                  <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                    <GrowthCell pct={rep.nonConversionPct > 0 ? -rep.nonConversionPct : null} />
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{formatRM(rep.asvRM, 2)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{formatRM(rep.aovRM, 2)}</td>
                  <td className="py-2.5 pl-3 text-right text-slate-700 tabular-nums">{rep.aqvQty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 2026 Monthly Matrix for Retail Reps */}
        <div className="overflow-x-auto pt-2 border-t border-slate-100">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-2 pr-3 font-medium">{isBm ? 'Wakil Jualan' : 'Sales Rep'}</th>
                {report.staffTrends.months.map((m) => (
                  <th key={m} className="text-right py-2 px-2 font-medium">
                    {m}
                  </th>
                ))}
                <th className="text-right py-2 px-2 font-medium">Total</th>
                <th className="text-right py-2 pl-2 font-medium">Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeRetailSeries.map((row) => (
                <tr key={row.name} className="hover:bg-slate-50/70">
                  <td className="py-2 pr-3 font-medium text-slate-900 whitespace-nowrap">{row.name}</td>
                  {row.months.map((v, idx) => (
                    <td key={idx} className="py-2 px-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                      {v.toLocaleString('en-MY', { maximumFractionDigits: 0 })}
                    </td>
                  ))}
                  <td className="py-2 px-2 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {retailMetric === 'sales' ? formatRM(row.total, 0) : row.total.toLocaleString('en-MY')}
                  </td>
                  <td className="py-2 pl-2 text-right text-slate-600 tabular-nums whitespace-nowrap">
                    {retailMetric === 'sales' ? formatRM(row.average, 0) : row.average.toLocaleString('en-MY')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

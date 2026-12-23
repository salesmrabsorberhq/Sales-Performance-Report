import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Language } from '../types/sales';
import type { B2BAccountRow, MasterSalesReport } from '../types/masterReport';
import { formatRM } from '../utils/i18n';
import { GrowthCell, GrowthComparisonTable } from './MasterOverviewView';

interface MasterB2BViewProps {
  report: MasterSalesReport;
  lang: Language;
}

type SortKey = 'currentSales' | 'lastMonthSales' | 'avgOrder' | 'name';

export function MasterB2BView({ report, lang }: MasterB2BViewProps) {
  const isBm = lang === 'bm';
  const [segmentFilter, setSegmentFilter] = useState<string>('all');
  const [saFilter, setSaFilter] = useState<string>('all');
  const [activeOnly, setActiveOnly] = useState<boolean>(true);
  const [officialOnly, setOfficialOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('currentSales');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [pageLimit, setPageLimit] = useState<number>(30);

  const saOptions = useMemo(() => {
    const set = new Set(report.b2bGrowth.accounts.map((a) => a.saName).filter(Boolean));
    return Array.from(set).sort();
  }, [report.b2bGrowth.accounts]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.b2bGrowth.accounts
      .filter((acc) => {
        if (segmentFilter !== 'all' && acc.segment !== segmentFilter) return false;
        if (saFilter !== 'all' && acc.saName !== saFilter) return false;
        if (activeOnly && acc.currentSales <= 0) return false;
        if (officialOnly && !acc.isOfficial) return false;
        if (q && !acc.name.toLowerCase().includes(q) && !acc.saName.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
        return ((a[sortBy] as number) - (b[sortBy] as number)) * dir;
      });
  }, [report.b2bGrowth.accounts, segmentFilter, saFilter, activeOnly, officialOnly, search, sortBy, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortAsc(key === 'name');
    }
  };

  const visibleAccounts = filteredAccounts.slice(0, pageLimit);

  return (
    <div className="space-y-6">
      {/* B2B Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {report.b2bGrowth.summary.map((seg) => (
          <div key={seg.name} className="bg-white border border-slate-200/90 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">{seg.name}</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {seg.contributionPct !== null && seg.contributionPct !== undefined
                  ? `${seg.contributionPct.toFixed(2)}%`
                  : '—'}
              </span>
            </div>
            <div className="text-2xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
              {formatRM(seg.currentSales, 2)}
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                MoM <GrowthCell pct={seg.momPct} />
              </span>
              <span>
                YoY <GrowthCell pct={seg.yoyPct} />
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* Team Active Dealer & Balance Target */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Status Dealer Aktif & Baki Sasaran Pasukan' : 'Team Active Dealers & Balance Sales Target'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {report.activeDealerTotal.activeDealers} / {report.activeDealerTotal.dealers}{' '}
              {isBm ? 'dealer aktif' : 'active dealers'} ({report.activeDealerTotal.activeRatePct.toFixed(2)}%) ·{' '}
              {report.activeDealerTotal.remainingDays} {isBm ? 'hari berbaki (Ahad dikecualikan)' : 'working days remaining'}
            </p>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-[11px] font-medium text-slate-500">
              {isBm ? 'Sasaran Harian Diperlukan' : 'Required Target / Day'}
            </div>
            <div className="text-lg font-semibold text-slate-900">
              {formatRM(report.activeDealerTotal.targetPerDay, 2)}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-2.5 pr-4 font-medium">{isBm ? 'Pasukan / SA' : 'Team / SA'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Bil. Dealer' : 'Dealers'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Aktif' : 'Active'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Kadar Aktif' : 'Active Rate'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Sumbangan' : 'Contrib.'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Baki Sasaran (RM)' : 'Balance Target'}</th>
                <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Hari' : 'Days'}</th>
                <th className="text-right py-2.5 pl-3 font-medium">{isBm ? 'Sasaran / Hari' : 'Target / Day'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.activeDealerTeams.map((t) => (
                <tr key={t.team} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{t.team}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{t.dealers}</td>
                  <td className="py-2.5 px-3 text-right font-medium text-slate-900 tabular-nums">{t.activeDealers}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">{t.activeRatePct.toFixed(2)}%</td>
                  <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">{t.contributionPct.toFixed(2)}%</td>
                  <td className="py-2.5 px-3 text-right font-medium text-slate-900 tabular-nums">
                    {formatRM(t.balanceTarget, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">{t.remainingDays}</td>
                  <td className="py-2.5 pl-3 text-right font-medium text-slate-900 tabular-nums">
                    {formatRM(t.targetPerDay, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 font-semibold text-slate-900 bg-slate-50/50">
                <td className="py-2.5 pr-4">{report.activeDealerTotal.team}</td>
                <td className="py-2.5 px-3 text-right tabular-nums">{report.activeDealerTotal.dealers}</td>
                <td className="py-2.5 px-3 text-right tabular-nums">{report.activeDealerTotal.activeDealers}</td>
                <td className="py-2.5 px-3 text-right tabular-nums">
                  {report.activeDealerTotal.activeRatePct.toFixed(2)}%
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums">100.00%</td>
                <td className="py-2.5 px-3 text-right tabular-nums">
                  {formatRM(report.activeDealerTotal.balanceTarget, 2)}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums">{report.activeDealerTotal.remainingDays}</td>
                <td className="py-2.5 pl-3 text-right tabular-nums">
                  {formatRM(report.activeDealerTotal.targetPerDay, 2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Branches Growth Breakdown */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          {isBm ? 'Prestasi Cawangan (B2B)' : 'Branches Sales Growth (MoM & YoY)'}
        </h2>
        <GrowthComparisonTable
          rows={[...report.overallGrowth.branches, ...report.overallGrowth.franchise]}
          isBm={isBm}
        />
      </section>

      {/* Full Searchable B2B Account Directory */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isBm ? 'Direktori Akaun B2B' : 'B2B Account Directory'} ({filteredAccounts.length} / {report.b2bGrowth.accounts.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBm
                ? 'Merangkumi semua cawangan, francais, Dealer HQ, dan dealer berdaftar'
                : 'Complete breakdown across Branches, Franchise, Dealer HQ, and Dealers'}
            </p>
          </div>
        </div>

        {/* Clean Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPageLimit(30);
              }}
              placeholder={isBm ? 'Cari nama akaun atau SA...' : 'Search account or SA name...'}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-slate-900"
            />
          </div>

          <select
            aria-label="Filter by segment"
            value={segmentFilter}
            onChange={(e) => {
              setSegmentFilter(e.target.value);
              setPageLimit(30);
            }}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-slate-900"
          >
            <option value="all">{isBm ? 'Semua Segmen' : 'All Segments'}</option>
            <option value="Branch">Branch</option>
            <option value="Franchise">Franchise</option>
            <option value="Dealer HQ">Dealer HQ</option>
            <option value="Dealer">Dealer</option>
          </select>

          <select
            aria-label="Filter by SA"
            value={saFilter}
            onChange={(e) => {
              setSaFilter(e.target.value);
              setPageLimit(30);
            }}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-slate-900"
          >
            <option value="all">{isBm ? 'Semua SA' : 'All SA'}</option>
            {saOptions.map((sa) => (
              <option key={sa} value={sa}>
                {sa}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none px-2 py-1">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
              className="rounded border-slate-300 text-slate-900 focus:ring-0"
            />
            <span>{isBm ? 'Ada jualan sahaja' : 'With current sales (> RM 0)'}</span>
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none px-2 py-1">
            <input
              type="checkbox"
              checked={officialOnly}
              onChange={(e) => setOfficialOnly(e.target.checked)}
              className="rounded border-slate-300 text-slate-900 focus:ring-0"
            />
            <span>Official</span>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-2.5 pr-4 font-medium">
                  <button type="button" onClick={() => handleSort('name')} className="hover:text-slate-900">
                    {isBm ? 'Nama Akaun' : 'Account Name'} {sortBy === 'name' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th className="text-left py-2.5 px-3 font-medium">{isBm ? 'Segmen' : 'Segment'}</th>
                <th className="text-left py-2.5 px-3 font-medium">SA</th>
                <th className="text-right py-2.5 px-3 font-medium">
                  <button type="button" onClick={() => handleSort('currentSales')} className="hover:text-slate-900">
                    {isBm ? 'Semasa' : 'Current'} {sortBy === 'currentSales' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th className="text-right py-2.5 px-3 font-medium">
                  <button type="button" onClick={() => handleSort('lastMonthSales')} className="hover:text-slate-900">
                    {isBm ? 'Bulan Lepas' : 'Last Month'} {sortBy === 'lastMonthSales' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th className="text-right py-2.5 px-3 font-medium">MoM %</th>
                <th className="text-right py-2.5 px-3 font-medium">YoY %</th>
                <th className="text-right py-2.5 pl-3 font-medium">
                  <button type="button" onClick={() => handleSort('avgOrder')} className="hover:text-slate-900">
                    Avg {sortBy === 'avgOrder' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleAccounts.map((acc: B2BAccountRow, idx: number) => (
                <tr key={`${acc.segment}-${acc.name}-${idx}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4">
                    <div className="font-medium text-slate-900">{acc.name}</div>
                    {(acc.isOfficial || acc.tier) && (
                      <div className="text-[11px] text-slate-400">
                        {acc.isOfficial ? 'Official' : ''}
                        {acc.isOfficial && acc.tier ? ' · ' : ''}
                        {acc.tier ? `Tier ${acc.tier}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{acc.segment}</td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    {acc.saName}
                    {acc.saNew && <span className="text-slate-400"> → {acc.saNew}</span>}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                    {formatRM(acc.currentSales, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                    {formatRM(acc.lastMonthSales, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <GrowthCell pct={acc.momPct} />
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <GrowthCell pct={acc.yoyPct} />
                  </td>
                  <td className="py-2.5 pl-3 text-right text-slate-600 tabular-nums">
                    {formatRM(acc.avgOrder, 2)}
                  </td>
                </tr>
              ))}
              {visibleAccounts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    {isBm ? 'Tiada akaun sepadan dengan penapis.' : 'No accounts match your filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredAccounts.length > visibleAccounts.length && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setPageLimit((n) => n + 50)}
              className="px-4 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {isBm
                ? `Papar lebih banyak (${filteredAccounts.length - visibleAccounts.length} berbaki)`
                : `Load more (${filteredAccounts.length - visibleAccounts.length} remaining)`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

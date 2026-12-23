import { Calendar, RefreshCw } from 'lucide-react';
import type { DashboardFilters, Language } from '../types/sales';

interface DateRangeBarProps {
  lang: Language;
  datePreset: DashboardFilters['datePreset'];
  startDate: string;
  endDate: string;
  availableYears?: string[];
  isLiveSheetsConnected: boolean;
  isSyncing: boolean;
  hasGoogleSession: boolean;
  canOpenGoogleSync?: boolean;
  lastSyncedAt: string | null;
  onDateChange: (patch: Partial<Pick<DashboardFilters, 'datePreset' | 'startDate' | 'endDate'>>) => void;
  onOpenGoogleSync: () => void;
  onQuickSync: () => void;
}

const MONTHS_LIST = [
  { val: '01', en: 'Jan', bm: 'Jan' },
  { val: '02', en: 'Feb', bm: 'Feb' },
  { val: '03', en: 'Mar', bm: 'Mac' },
  { val: '04', en: 'Apr', bm: 'Apr' },
  { val: '05', en: 'May', bm: 'Mei' },
  { val: '06', en: 'Jun', bm: 'Jun' },
  { val: '07', en: 'Jul', bm: 'Jul' },
  { val: '08', en: 'Aug', bm: 'Ogos' },
  { val: '09', en: 'Sep', bm: 'Sep' },
  { val: '10', en: 'Oct', bm: 'Okt' },
  { val: '11', en: 'Nov', bm: 'Nov' },
  { val: '12', en: 'Dec', bm: 'Dis' },
];

function getMonthBounds(year: string, monthVal: string): { start: string; end: string } {
  const y = Number(year);
  const m = Number(monthVal);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${year}-${monthVal}-01`,
    end: `${year}-${monthVal}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function DateRangeBar({
  lang,
  datePreset,
  startDate,
  endDate,
  availableYears = ['2026', '2025'],
  isLiveSheetsConnected,
  isSyncing,
  hasGoogleSession,
  canOpenGoogleSync = true,
  lastSyncedAt,
  onDateChange,
  onOpenGoogleSync,
  onQuickSync,
}: DateRangeBarProps) {
  const isBm = lang === 'bm';

  const presets: { id: DashboardFilters['datePreset']; label: string }[] = [
    { id: 'all', label: isBm ? 'Semua' : 'All Dates' },
    { id: 'this_month', label: isBm ? 'Bulan Ini' : 'This Month' },
    { id: 'last_month', label: isBm ? 'Bulan Lepas' : 'Last Month' },
    { id: 'last_30', label: isBm ? '30 Hari' : '30 Days' },
    { id: 'last_90', label: isBm ? '90 Hari' : '90 Days' },
  ];

  // Derive active Year / Month dropdown state when custom matches full year or full single month
  const defaultYear = availableYears[0] || String(new Date().getFullYear());
  const selectedYear =
    datePreset === 'custom' &&
    startDate &&
    endDate &&
    startDate.slice(0, 4) === endDate.slice(0, 4)
      ? startDate.slice(0, 4)
      : 'all';

  const selectedMonth = (() => {
    if (datePreset !== 'custom' || !startDate || !endDate) return 'all';
    const yr = startDate.slice(0, 4);
    const mo = startDate.slice(5, 7);
    if (yr !== endDate.slice(0, 4) || mo !== endDate.slice(5, 7)) return 'all';
    const bounds = getMonthBounds(yr, mo);
    return startDate === bounds.start && endDate === bounds.end ? mo : 'all';
  })();

  const handleYearSelect = (yr: string) => {
    if (yr === 'all') {
      onDateChange({ datePreset: 'all', startDate: '', endDate: '' });
      return;
    }
    if (selectedMonth !== 'all') {
      const bounds = getMonthBounds(yr, selectedMonth);
      onDateChange({ datePreset: 'custom', startDate: bounds.start, endDate: bounds.end });
    } else {
      onDateChange({
        datePreset: 'custom',
        startDate: `${yr}-01-01`,
        endDate: `${yr}-12-31`,
      });
    }
  };

  const handleMonthSelect = (mo: string) => {
    const targetYr = selectedYear !== 'all' ? selectedYear : defaultYear;
    if (mo === 'all') {
      if (selectedYear !== 'all') {
        onDateChange({
          datePreset: 'custom',
          startDate: `${selectedYear}-01-01`,
          endDate: `${selectedYear}-12-31`,
        });
      } else {
        onDateChange({ datePreset: 'all', startDate: '', endDate: '' });
      }
      return;
    }
    const bounds = getMonthBounds(targetYr, mo);
    onDateChange({ datePreset: 'custom', startDate: bounds.start, endDate: bounds.end });
  };

  const handleCustomInput = (field: 'startDate' | 'endDate', val: string) => {
    onDateChange({
      datePreset: 'custom',
      [field]: val,
    });
  };

  return (
    <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 no-print">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-0.5">
          <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span className="hidden lg:inline">{isBm ? 'Tempoh:' : 'Period:'}</span>
        </div>

        {/* Preset Buttons */}
        <div className="inline-flex flex-wrap items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg max-w-full">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onDateChange({ datePreset: p.id })}
              className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                datePreset === p.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Quick Year & Month Selectors */}
        <div className="flex items-center gap-1.5">
          <select
            aria-label={isBm ? 'Pilih tahun' : 'Filter by year'}
            value={selectedYear}
            onChange={(e) => handleYearSelect(e.target.value)}
            className="px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
          >
            <option value="all">{isBm ? 'Semua Tahun' : 'All Years'}</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            aria-label={isBm ? 'Pilih bulan' : 'Filter by month'}
            value={selectedMonth}
            onChange={(e) => handleMonthSelect(e.target.value)}
            className="px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
          >
            <option value="all">{isBm ? 'Semua Bulan' : 'All Months'}</option>
            {MONTHS_LIST.map((m) => (
              <option key={m.val} value={m.val}>
                {isBm ? m.bm : m.en}
              </option>
            ))}
          </select>
        </div>

        {/* Custom Adjustable Day-Level Start / End Date Inputs */}
        <div className="flex items-center gap-1.5 text-xs">
          <label htmlFor="global-start-date" className="text-slate-500 font-medium hidden xl:inline">
            {isBm ? 'Dari' : 'From'}
          </label>
          <input
            id="global-start-date"
            type="date"
            aria-label={isBm ? 'Tarikh mula' : 'Start date'}
            value={startDate}
            onChange={(e) => handleCustomInput('startDate', e.target.value)}
            className={`px-2 py-1 text-xs border rounded-lg bg-white tabular-nums focus:outline-none focus:border-slate-900 ${
              datePreset === 'custom' && startDate
                ? 'border-slate-900 font-medium text-slate-900'
                : 'border-slate-200 text-slate-700'
            }`}
          />
          <span className="text-slate-400">–</span>
          <label htmlFor="global-end-date" className="text-slate-500 font-medium hidden xl:inline">
            {isBm ? 'Hingga' : 'To'}
          </label>
          <input
            id="global-end-date"
            type="date"
            aria-label={isBm ? 'Tarikh tamat' : 'End date'}
            value={endDate}
            onChange={(e) => handleCustomInput('endDate', e.target.value)}
            className={`px-2 py-1 text-xs border rounded-lg bg-white tabular-nums focus:outline-none focus:border-slate-900 ${
              datePreset === 'custom' && endDate
                ? 'border-slate-900 font-medium text-slate-900'
                : 'border-slate-200 text-slate-700'
            }`}
          />
          {datePreset === 'custom' && (
            <button
              type="button"
              onClick={() => onDateChange({ datePreset: 'all', startDate: '', endDate: '' })}
              className="px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 rounded-md whitespace-nowrap"
            >
              {isBm ? 'Reset' : 'Reset'}
            </button>
          )}
        </div>
      </div>

      {/* Live Sync Action (only shown when user has Sheet access) */}
      {canOpenGoogleSync && (
        <div className="flex items-center gap-2.5 text-xs shrink-0">
          {isLiveSheetsConnected && lastSyncedAt && (
            <span className="hidden 2xl:inline text-[11px] text-slate-500 tabular-nums">
              {isBm ? 'Disegerak:' : 'Synced:'}{' '}
              {new Date(lastSyncedAt).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          {hasGoogleSession && isLiveSheetsConnected ? (
            <button
              type="button"
              onClick={onQuickSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isSyncing ? (isBm ? 'Sync...' : 'Syncing...') : isBm ? 'Sync Google Sheet' : 'Sync Sheet'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenGoogleSync}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>{isBm ? 'Sambung Google Sheet' : 'Connect Google Sheet'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

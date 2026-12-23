import { useState } from 'react';
import { CheckCircle2, RefreshCw, LogOut, AlertCircle } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Language } from '../types/sales';
import type { DashboardTallyCheck } from '../utils/salesAnalytics';
import { TARGET_REPORT_TABS, type MultiTabParseResult } from '../utils/multiTabSheetsParser';
import { formatRM } from '../utils/i18n';

export type AutoSyncInterval = 'off' | '5m' | '15m';

interface GoogleSheetsSyncPanelProps {
  lang: Language;
  user: User | null;
  hasToken: boolean;
  isSigningIn: boolean;
  isSyncing: boolean;
  authError: string | null;
  syncError: string | null;
  sheetUrl: string;
  autoSyncInterval: AutoSyncInterval;
  lastSyncedMultiTab: MultiTabParseResult | null;
  tallyCheck?: DashboardTallyCheck | null;
  onChangeSheetUrl: (url: string) => void;
  onChangeAutoSync: (interval: AutoSyncInterval) => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onSyncNow: () => void;
}

export function GoogleSheetsSyncPanel({
  lang,
  user,
  hasToken,
  isSigningIn,
  isSyncing,
  authError,
  syncError,
  sheetUrl,
  autoSyncInterval,
  lastSyncedMultiTab,
  tallyCheck,
  onChangeSheetUrl,
  onChangeAutoSync,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncNow,
}: GoogleSheetsSyncPanelProps) {
  const isBm = lang === 'bm';
  const [touched, setTouched] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    onSyncNow();
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isBm
              ? 'Sambungan Auto-Read Google Sheets (Kemas Kini Harian)'
              : 'Live Google Sheets Auto-Sync (Daily Update)'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            {isBm
              ? 'Kemas kini Google Sheet "Sales Performance Report" seperti biasa. Sistem membaca tab Data 1 dan Dashboard Sales secara automatik, serta mengasingkan rekod Claim & Warranty dan Marketing daripada jumlah jualan.'
              : 'Update your "Sales Performance Report" Google Sheet daily. Syncing reads Data 1 and Dashboard Sales automatically and excludes Claim & Warranty and Marketing rows from Sales totals.'}
          </p>
        </div>

        {/* Account Status / Sign in with Google */}
        <div className="shrink-0">
          {user && hasToken ? (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs font-medium text-slate-900">{user.displayName || user.email}</div>
                <div className="text-[11px] text-emerald-700">
                  {isBm ? 'Google Sheets disambung' : 'Google Sheets connected'}
                </div>
              </div>
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBm ? 'Log Keluar' : 'Sign out'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={isSigningIn}
              className="gsi-material-button inline-flex items-center gap-2.5 px-4 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50 shadow-2xs"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{isSigningIn ? (isBm ? 'Menyambung...' : 'Signing in...') : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </div>

      {authError && (
        <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{authError}</span>
        </div>
      )}

      {syncError && (
        <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
          {!hasToken && (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="px-2.5 py-1 text-[11px] font-medium bg-white border border-red-300 rounded text-red-700 hover:bg-red-50 whitespace-nowrap"
            >
              Sign in with Google
            </button>
          )}
        </div>
      )}

      {/* Sheet Link + Auto-Sync Settings */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-7">
          <label htmlFor="live-gsheet-url" className="block text-xs font-medium text-slate-700 mb-1">
            {isBm ? 'Link / ID Google Sheet "Sales Performance Report"' : 'Google Sheet URL or Spreadsheet ID'}
          </label>
          <input
            id="live-gsheet-url"
            type="text"
            value={sheetUrl}
            onChange={(e) => onChangeSheetUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
          />
          {touched && !sheetUrl.trim() && (
            <span className="text-[11px] text-red-600 mt-1 block">
              {isBm ? 'Sila masukkan link Google Sheet anda.' : 'Enter your Google Sheet URL.'}
            </span>
          )}
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="auto-sync-interval" className="block text-xs font-medium text-slate-700 mb-1">
            {isBm ? 'Auto-Read Berkala' : 'Auto-Refresh Interval'}
          </label>
          <select
            id="auto-sync-interval"
            value={autoSyncInterval}
            onChange={(e) => onChangeAutoSync(e.target.value as AutoSyncInterval)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
          >
            <option value="5m">{isBm ? 'Setiap 5 minit (Auto)' : 'Every 5 minutes (Auto)'}</option>
            <option value="15m">{isBm ? 'Setiap 15 minit (Auto)' : 'Every 15 minutes (Auto)'}</option>
            <option value="off">{isBm ? 'Manual sahaja' : 'Manual only'}</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <button
            type="submit"
            disabled={isSyncing || !hasToken}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isSyncing ? (isBm ? 'Membaca...' : 'Syncing...') : isBm ? 'Sync Sekarang' : 'Sync Now'}</span>
          </button>
        </div>
      </form>

      {/* 6 Required Tabs Status Grid */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700">
            {isBm
              ? 'Tab Sumber Data (Overview merujuk Data 1 & Dashboard Sales):'
              : 'Source Tabs (Overview uses Data 1 & Dashboard Sales):'}
          </span>
          {lastSyncedMultiTab && (
            <span className="text-[11px] text-emerald-700 inline-flex items-center gap-1.5 tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {lastSyncedMultiTab.data1Found
                ? `Data 1: ${lastSyncedMultiTab.data1Records.length.toLocaleString('en-MY')} ${
                    isBm ? 'rekod' : 'rows'
                  }`
                : `${lastSyncedMultiTab.records.length.toLocaleString('en-MY')} ${
                    isBm ? 'rekod' : 'rows'
                  }`}{' '}
              ·{' '}
              {new Date(lastSyncedMultiTab.syncedAt).toLocaleTimeString('en-MY', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>

        {tallyCheck && (
          <div className="border border-slate-200/80 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <span className="font-medium text-slate-800">
              {tallyCheck.dashboardTabName} ({tallyCheck.dashboardPeriodLabel})
            </span>
            <div className="flex flex-wrap items-center gap-3 tabular-nums text-slate-600">
              <span>
                Data 1 Sales: <strong className="text-slate-900">{formatRM(tallyCheck.data1TotalSales, 2)}</strong> vs{' '}
                {tallyCheck.dashboardTabName}:{' '}
                <strong className="text-slate-900">{formatRM(tallyCheck.dashboardTotalSales, 2)}</strong>{' '}
                <span className={tallyCheck.isTallied ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                  ({tallyCheck.isTallied ? (isBm ? 'Tally ✓' : 'Tallied ✓') : formatRM(tallyCheck.difference, 2)})
                </span>
              </span>
              {tallyCheck.nonSalesSummary.total > 0 && (
                <span className="text-amber-700 font-medium">
                  · {isBm ? 'Diasingkan (Claim / Marketing):' : 'Excluded (Claim / Mktg):'}{' '}
                  {formatRM(tallyCheck.nonSalesSummary.total, 2)}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {TARGET_REPORT_TABS.map((spec) => {
            const summary = lastSyncedMultiTab?.tabSummaries.find((s) => s.specId === spec.id);
            const isPrimary = spec.id === 'data_1';
            return (
              <div
                key={spec.id}
                className={`border rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                  isPrimary ? 'border-slate-900/30 bg-slate-50/50' : 'border-slate-200/80'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate" title={spec.expectedName}>
                    {spec.expectedName}
                    {isPrimary ? (isBm ? ' · Utama' : ' · Primary') : ''}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {summary
                      ? summary.found
                        ? `${summary.recordCount} ${isBm ? 'rekod' : 'rows'}${
                            summary.minDate && summary.maxDate
                              ? ` · ${summary.minDate} – ${summary.maxDate}`
                              : ''
                          }`
                        : isBm
                        ? 'Tab tidak dijumpai dalam sheet'
                        : 'Tab not found in sheet'
                      : isBm
                      ? 'Menunggu sambungan Google Sheet'
                      : 'Awaiting Google Sheet sync'}
                  </div>
                  {summary && summary.found && summary.nonSalesCount > 0 && (
                    <div className="text-[11px] text-amber-700 tabular-nums mt-0.5">
                      {isBm ? 'Asingkan bukan jualan:' : 'Excluded non-sales:'}{' '}
                      {formatRM(summary.nonSalesRevenue, 2)} ({summary.nonSalesCount})
                    </div>
                  )}
                </div>
                <div className="text-right font-medium tabular-nums shrink-0 text-slate-900">
                  {summary && summary.found ? formatRM(summary.totalRevenue, 2) : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

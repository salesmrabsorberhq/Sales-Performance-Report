import { useMemo, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, RefreshCw, Upload, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import type { DashboardFilters, Language } from '../types/sales';
import type { DailyHQEntry, MasterSalesReport } from '../types/masterReport';
import { formatRM } from '../utils/i18n';
import { parseDelimitedText } from '../utils/sheetParser';
import {
  aggregateDailyHQToWorkshopAndLeads,
  detectDailyHQHeaderRow,
  isDailyHQSheet,
  parseDailyHQRows,
} from '../utils/dailyHQParser';

interface MasterWorkshopViewProps {
  report: MasterSalesReport;
  lang: Language;
  dailyHQEntries?: DailyHQEntry[];
  dailyHQSource?: string;
  filters?: DashboardFilters;
  hasGoogleSession?: boolean;
  isSyncing?: boolean;
  onApplyDailyHQEntries?: (entries: DailyHQEntry[], sourceName: string) => void;
  onConnectLiveSheets?: () => void;
  onQuickSync?: () => void;
}

const LOG_PAGE_SIZE = 15;

export function MasterWorkshopView({
  report,
  lang,
  dailyHQEntries = [],
  dailyHQSource,
  filters,
  hasGoogleSession = false,
  isSyncing = false,
  onApplyDailyHQEntries,
  onConnectLiveSheets,
  onQuickSync,
}: MasterWorkshopViewProps) {
  const isBm = lang === 'bm';
  const [modelSearch, setModelSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logPage, setLogPage] = useState(1);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const hasDailyHQ = dailyHQEntries.length > 0;

  const aggregated = useMemo(() => {
    if (!hasDailyHQ) return null;
    return aggregateDailyHQToWorkshopAndLeads(dailyHQEntries, report.workshopAndLeads, filters);
  }, [hasDailyHQ, dailyHQEntries, report.workshopAndLeads, filters]);

  const wk = aggregated ? aggregated.workshopAndLeads : report.workshopAndLeads;

  const sortedModels = useMemo(() => {
    return [...wk.carModels].sort((a, b) => b.value - a.value);
  }, [wk.carModels]);

  const filteredModels = sortedModels.filter((m) =>
    m.name.toLowerCase().includes(modelSearch.trim().toLowerCase())
  );

  const filteredLogEntries = useMemo(() => {
    if (!aggregated) return [];
    const q = logSearch.trim().toLowerCase();
    const rows = aggregated.filteredEntries;
    if (!q) return rows;
    return rows.filter((e) =>
      `${e.date} ${e.customerName ?? ''} ${e.visitType} ${e.leadType} ${e.leadPlatform} ${e.state} ${e.serviceType} ${e.workshopBay} ${e.staffAppointment} ${e.staffWorkshop} ${e.carBrand} ${e.carModel} ${e.productPurchase} ${e.paymentType}`
        .toLowerCase()
        .includes(q)
    );
  }, [aggregated, logSearch]);

  const totalLogPages = Math.max(1, Math.ceil(filteredLogEntries.length / LOG_PAGE_SIZE));
  const safePage = Math.min(logPage, totalLogPages);
  const pagedLogEntries = filteredLogEntries.slice(
    (safePage - 1) * LOG_PAGE_SIZE,
    safePage * LOG_PAGE_SIZE
  );

  const handleDailyHQFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onApplyDailyHQEntries) return;
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const lower = file.name.toLowerCase();
      let raw2d: string[][] = [];
      let label = file.name;

      if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt') || !lower.includes('.')) {
        const text = await file.text();
        const grid = parseDelimitedText(text, file.name);
        raw2d = [grid.headers, ...grid.rows];
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        let targetSheet = wb.SheetNames.find((name) =>
          /daily.*sales.*report.*hq|daily.*hq/i.test(name)
        );
        if (!targetSheet) {
          for (const name of wb.SheetNames) {
            const ws = wb.Sheets[name];
            const probe = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false });
            const probeStr = probe.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []));
            const hdrIdx = detectDailyHQHeaderRow(probeStr);
            const headers = probeStr[hdrIdx] ?? [];
            if (isDailyHQSheet(headers, name)) {
              targetSheet = name;
              break;
            }
          }
        }
        targetSheet = targetSheet ?? wb.SheetNames[0];
        if (!targetSheet) {
          setUploadError(isBm ? 'Tiada tab dijumpai dalam fail Excel.' : 'No worksheet found in file.');
          return;
        }
        const ws = wb.Sheets[targetSheet];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false });
        raw2d = rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []));
        label = `${file.name} (${targetSheet})`;
      }

      const parsed = parseDailyHQRows(raw2d);
      if (parsed.length === 0) {
        setUploadError(
          isBm
            ? 'Tiada rekod sah dijumpai dalam fail Data Daily Sales Report HQ.'
            : 'No valid Workshop & Leads rows were detected in the uploaded file.'
        );
        return;
      }

      onApplyDailyHQEntries(parsed, label);
      setLogPage(1);
      setUploadSuccess(
        isBm
          ? `${parsed.length} rekod daripada "${label}" berjaya dimuatkan ke Workshop & Leads.`
          : `Loaded ${parsed.length} records from "${label}" into Workshop & Leads.`
      );
    } catch {
      setUploadError(
        isBm
          ? 'Gagal membaca fail. Sila muat naik fail .xlsx, .xls atau .csv yang sah.'
          : 'Could not read file. Please upload a valid .xlsx, .xls, or .csv spreadsheet.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Data Source & Auto-Read Banner for Data Daily Sales Report HQ */}
      <section className="bg-white border border-slate-200/90 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          {hasDailyHQ ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          ) : (
            <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="font-semibold text-slate-900">
              {hasDailyHQ
                ? isBm
                  ? `Sumber: Data Daily Sales Report HQ (${aggregated?.filteredEntries.length.toLocaleString('en-MY') ?? dailyHQEntries.length} rekod)`
                  : `Source: Data Daily Sales Report HQ (${aggregated?.filteredEntries.length.toLocaleString('en-MY') ?? dailyHQEntries.length} records)`
                : isBm
                ? 'Menunggu Data Sheet "Data Daily Sales Report HQ"'
                : 'Awaiting "Data Daily Sales Report HQ" Sheet Data'}
            </div>
            <div className="text-slate-500 mt-0.5">
              {hasDailyHQ
                ? dailyHQSource ||
                  (isBm
                    ? 'Semua metrik bengkel, bay, staf, model kereta & leads dikira terus daripada tab Data Daily Sales Report HQ.'
                    : 'All workshop, bay, staff, vehicle model & lead breakdowns are calculated directly from Data Daily Sales Report HQ.')
                : isBm
                ? 'Sambung Google Sheet atau muat naik tab "Data Daily Sales Report HQ" (.xlsx / .csv) untuk mengisi semua pecahan bengkel dan leads secara automatik.'
                : 'Sync your Google Sheet or upload the "Data Daily Sales Report HQ" (.xlsx / .csv) tab to populate all workshop and lead breakdowns automatically.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onApplyDailyHQEntries && (
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBm ? 'Muat Naik HQ (.xlsx/.csv)' : 'Upload HQ Sheet'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt"
                onChange={handleDailyHQFileUpload}
                className="sr-only"
              />
            </label>
          )}
          {hasGoogleSession && onQuickSync ? (
            <button
              type="button"
              onClick={onQuickSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isSyncing ? (isBm ? 'Sync...' : 'Syncing...') : isBm ? 'Sync Google Sheet' : 'Sync Google Sheet'}</span>
            </button>
          ) : (
            onConnectLiveSheets && (
              <button
                type="button"
                onClick={onConnectLiveSheets}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <span>{isBm ? 'Sambung Google Sheet' : 'Connect Google Sheet'}</span>
              </button>
            )
          )}
        </div>
      </section>

      {uploadError && (
        <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      )}

      {uploadSuccess && (
        <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{uploadSuccess}</span>
        </div>
      )}

      {/* Top KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isBm ? 'Jumlah Lawatan Pelanggan' : 'Total Customer Visits'}
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {wk.totalCustomerVisit.toLocaleString('en-MY')}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {hasDailyHQ && aggregated
              ? aggregated.startDate || aggregated.endDate
                ? `${aggregated.startDate || '...'} – ${aggregated.endDate || '...'}`
                : isBm
                ? 'Semua tarikh HQ'
                : 'All HQ dates'
              : report.periodLabel}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isBm ? 'Temujanji / Walk-In' : 'Appointment / Walk-In'}
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {wk.appointmentCount} / {wk.walkInCount}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {isBm ? 'Purata masa:' : 'Avg install:'} {wk.avgInstallTime}
            {wk.totalHours && wk.totalHours !== '—' && wk.totalHours !== '0:00:00'
              ? ` · Total ${wk.totalHours}`
              : ''}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isBm ? 'Kos Buruh & Caj Servis' : 'Labour Cost & Service'}
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {formatRM(wk.labourCost, 2)}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {isBm ? 'Purata belanja HQ:' : 'Avg Spend HQ:'} {formatRM(wk.avgSpendHQ, 2)}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {isBm ? 'Prospek / Leads / Pelanggan' : 'Prospects / Leads / Customers'}
          </div>
          <div className="text-2xl font-semibold text-slate-900 mt-1.5 tabular-nums">
            {wk.leadTotals.totalProspect} / {wk.leadTotals.totalLeads} / {wk.leadTotals.totalCustomer}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            {isBm ? 'Jumlah kenderaan:' : 'Vehicles:'} {wk.totalVehicleQty}
          </div>
        </div>
      </section>

      {/* Lead Sources Summary */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            {isBm ? 'Pecahan Sumber Lead & Platform' : 'Lead Channels & Attribution'}
          </h2>
          <span className="text-xs text-slate-400">
            {hasDailyHQ
              ? isBm
                ? 'Dikira terus dari sheet Data Daily Sales Report HQ'
                : 'Aggregated directly from Data Daily Sales Report HQ'
              : isBm
              ? 'Rekod dari helaian Master (sambung HQ untuk data terperinci)'
              : 'From Master sheet (sync HQ tab for detailed totals)'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { name: 'TikTok', value: wk.leadTotals.tiktok },
            { name: 'Meta', value: wk.leadTotals.meta },
            { name: 'YouTube', value: wk.leadTotals.youtube },
            { name: 'Google', value: wk.leadTotals.google },
            { name: 'Billboard', value: wk.leadTotals.billboard },
            { name: 'Event', value: wk.leadTotals.event },
            { name: 'Referral', value: wk.leadTotals.referral },
          ].map((item) => (
            <div key={item.name} className="border border-slate-200/80 rounded-lg p-3">
              <div className="text-xs text-slate-500">{item.name}</div>
              <div className="text-lg font-semibold text-slate-900 mt-1 tabular-nums">{item.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Workshop Operations Breakdown Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <CountCard title={isBm ? 'Jenis Servis' : 'Service Type'} rows={wk.serviceTypes} />
        <CountCard title={isBm ? 'Prestasi Bay Bengkel' : 'Workshop Bays'} rows={wk.workshopBays} />
        <CountCard title={isBm ? 'Pembelian Produk' : 'Product Categories'} rows={wk.productPurchases} />
        <CountCard title={isBm ? 'Kaedah Pembayaran' : 'Payment Methods'} rows={wk.paymentTypes} />
      </section>

      {/* Bays Labour & Staff Operations */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <CountCard
          title={isBm ? 'Kos Buruh & Pemasangan (Bay)' : 'Labour Cost & Install by Bay'}
          rows={wk.labourByBay}
          formatValue={(v) => formatRM(v, 2)}
        />
        <CountCard
          title={isBm ? 'Staf Temujanji' : 'Staff Appointment Rep'}
          rows={wk.staffAppointment}
        />
        <CountCard
          title={isBm ? 'Staf Bengkel (Caj Servis)' : 'Staff Workshop (Service Charges)'}
          rows={wk.staffWorkshop}
          formatValue={(v) => formatRM(v, 2)}
        />
      </section>

      {/* Car Brands, Lead Platforms, States & Lead Types */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <CountCard title={isBm ? 'Jenama Kereta Servis' : 'Car Brands Serviced'} rows={wk.carBrands} />
        <CountCard title={isBm ? 'Platform Leads' : 'Lead Platforms'} rows={wk.leadPlatforms} />
        <CountCard title={isBm ? 'Kawasan Negeri (Lead Reach)' : 'Lead Reach by State'} rows={wk.leadStates} />
        <CountCard title={isBm ? 'Jenis Lead' : 'Type of Lead'} rows={wk.leadTypes} />
      </section>

      {/* Supported Car Models Directory */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            {isBm ? 'Senarai Model Kenderaan' : 'Vehicle Models Tracked'} ({filteredModels.length})
          </h2>
          <input
            type="search"
            value={modelSearch}
            onChange={(e) => setModelSearch(e.target.value)}
            placeholder={isBm ? 'Cari model kereta...' : 'Search car model...'}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white w-56 focus:outline-none focus:border-slate-900"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-80 overflow-y-auto pr-1">
          {filteredModels.map((m) => (
            <div
              key={m.name}
              className={`flex items-center justify-between gap-2 px-3 py-2 border rounded-lg text-xs ${
                m.value > 0 ? 'border-slate-300 bg-slate-50/70' : 'border-slate-100'
              }`}
            >
              <span className="text-slate-700 truncate" title={m.name}>
                {m.name}
              </span>
              <span
                className={`font-medium tabular-nums ${
                  m.value > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'
                }`}
              >
                {m.value}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Entries Log from Data Daily Sales Report HQ */}
      {hasDailyHQ && aggregated && (
        <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {isBm
                  ? 'Rekod Harian (Data Daily Sales Report HQ)'
                  : 'Daily Log Entries (Data Daily Sales Report HQ)'}{' '}
                ({filteredLogEntries.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isBm
                  ? 'Jumlah jualan direkodkan:'
                  : 'Total logged sales:'}{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatRM(aggregated.totalSalesAmount, 2)}
                </strong>
              </p>
            </div>
            <input
              type="search"
              value={logSearch}
              onChange={(e) => {
                setLogSearch(e.target.value);
                setLogPage(1);
              }}
              placeholder={isBm ? 'Cari pelanggan, model, staf, bay...' : 'Search customer, model, staff, bay...'}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white w-64 focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left py-2.5 pr-3 font-medium">{isBm ? 'Tarikh' : 'Date'}</th>
                  <th className="text-left py-2.5 px-2.5 font-medium">{isBm ? 'Lawatan / Lead' : 'Visit / Lead'}</th>
                  <th className="text-left py-2.5 px-2.5 font-medium">{isBm ? 'Platform & Negeri' : 'Platform & State'}</th>
                  <th className="text-left py-2.5 px-2.5 font-medium">{isBm ? 'Servis & Bay' : 'Service & Bay'}</th>
                  <th className="text-left py-2.5 px-2.5 font-medium">{isBm ? 'Staf (Appt / Bengkel)' : 'Staff (Appt / Wkshp)'}</th>
                  <th className="text-left py-2.5 px-2.5 font-medium">{isBm ? 'Model & Produk' : 'Vehicle & Product'}</th>
                  <th className="text-right py-2.5 px-2.5 font-medium">{isBm ? 'Buruh (RM)' : 'Labour (RM)'}</th>
                  <th className="text-right py-2.5 pl-2.5 font-medium">{isBm ? 'Jualan (RM)' : 'Sales (RM)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedLogEntries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      {isBm ? 'Tiada rekod sepadan.' : 'No matching records.'}
                    </td>
                  </tr>
                ) : (
                  pagedLogEntries.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                        <div>{row.date || '—'}</div>
                        {row.customerName && (
                          <div className="font-sans text-[11px] text-slate-500 truncate max-w-[130px]">
                            {row.customerName}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{row.visitType}</div>
                        <div className="text-[11px] text-slate-500">{row.leadType || '—'}</div>
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="text-slate-800">{row.leadPlatform || '—'}</div>
                        <div className="text-[11px] text-slate-500">{row.state || '—'}</div>
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="text-slate-800">{row.serviceType || '—'}</div>
                        <div className="text-[11px] text-slate-500">{row.workshopBay || '—'}</div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="text-slate-800 truncate max-w-[140px]">
                          {row.staffAppointment || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                          {row.staffWorkshop || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-medium text-slate-900 truncate max-w-[200px]" title={row.carModel}>
                          {row.carModel || row.carBrand || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]" title={row.productPurchase}>
                          {row.productPurchase || '—'}
                          {row.paymentType ? ` · ${row.paymentType}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatRM(row.labourCost, 2)}
                      </td>
                      <td className="py-2.5 pl-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatRM(row.salesAmount, 2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalLogPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span className="tabular-nums">
                {isBm ? 'Halaman' : 'Page'} {safePage} / {totalLogPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-50"
                >
                  {isBm ? 'Sebelum' : 'Prev'}
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalLogPages}
                  onClick={() => setLogPage((p) => Math.min(totalLogPages, p + 1))}
                  className="px-2.5 py-1 border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-50"
                >
                  {isBm ? 'Seterusnya' : 'Next'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function CountCard({
  title,
  rows,
  formatValue,
}: {
  title: string;
  rows: { name: string; value: number }[];
  formatValue?: (val: number) => string;
}) {
  const sortedRows = useMemo(() => [...rows].sort((a, b) => b.value - a.value), [rows]);

  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
        {sortedRows.length === 0 ? (
          <div className="py-4 text-xs text-slate-400">—</div>
        ) : (
          sortedRows.map((r) => (
            <div key={r.name} className="py-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-700 truncate" title={r.name}>
                {r.name}
              </span>
              <span
                className={`font-medium tabular-nums shrink-0 ${
                  r.value > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'
                }`}
              >
                {formatValue ? formatValue(r.value) : r.value}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

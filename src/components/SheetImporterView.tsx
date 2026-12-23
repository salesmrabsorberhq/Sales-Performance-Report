import { useState } from 'react';
import { CheckCircle2, ClipboardPaste, FileSpreadsheet, Link2, RotateCcw, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import type { User } from 'firebase/auth';
import type {
  CanonicalField,
  ColumnMapping,
  DatasetMeta,
  Language,
  ParsedSheetGrid,
  SaleRecord,
} from '../types/sales';
import {
  autoDetectColumnMapping,
  materializeSheetRecords,
  parseDelimitedText,
} from '../utils/sheetParser';
import { isMasterReportCsv, parseMasterReportCsv } from '../utils/masterReportParser';
import type { MultiTabParseResult } from '../utils/multiTabSheetsParser';
import type { DashboardTallyCheck } from '../utils/salesAnalytics';
import type { DailyHQEntry, MasterSalesReport } from '../types/masterReport';
import { isDailyHQSheet, parseDailyHQRows } from '../utils/dailyHQParser';
import { formatRM } from '../utils/i18n';
import { GoogleSheetsSyncPanel, type AutoSyncInterval } from './GoogleSheetsSyncPanel';

export interface LiveGoogleSyncProps {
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

interface SheetImporterViewProps {
  datasetMeta: DatasetMeta;
  lang: Language;
  activeMasterReport?: MasterSalesReport | null;
  liveSync?: LiveGoogleSyncProps;
  onApplyDataset: (records: SaleRecord[], meta: DatasetMeta) => void;
  onApplyMasterReport?: (report: MasterSalesReport) => void;
  onApplyDailyHQEntries?: (entries: DailyHQEntry[], sourceName: string) => void;
  onReloadMasterSheet?: () => Promise<void>;
  onResetSample: () => void;
  onExportCsv: () => void;
}

type ImportMode = 'paste' | 'upload' | 'url';

const FIELD_DEFINITIONS: { key: CanonicalField; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Date / Tarikh' },
  { key: 'product', label: 'Product / SKU / Item', required: true },
  { key: 'revenue', label: 'Total Sales (RM)', required: true },
  { key: 'qty', label: 'Quantity / Units' },
  { key: 'unitPrice', label: 'Unit Price (RM)' },
  { key: 'branch', label: 'Branch / Outlet' },
  { key: 'salesperson', label: 'Salesperson / Staff' },
  { key: 'channel', label: 'Channel / Platform' },
  { key: 'category', label: 'Category' },
  { key: 'status', label: 'Order Status' },
  { key: 'id', label: 'Invoice / Order ID' },
  { key: 'vehicleModel', label: 'Vehicle Model' },
  { key: 'customer', label: 'Customer Name' },
];

const EXAMPLE_TSV = `Tarikh\tNo Resit\tCawangan\tNama Staff\tSaluran\tKategori\tProduk\tModel Kereta\tKuantiti\tJumlah (RM)\tModal (RM)\tStatus
01/12/2026\tMA-901\tShah Alam HQ\tAiman Hakim\tWalk-In Workshop\tSuspension Kit\tMr. Absorber Pro Adjustable\tHonda Civic FC\t2\t4900\t3300\tCompleted
04/12/2026\tMA-902\tBangi Workshop\tFarah Nabila\tShopee\tAbsorber\tKYB Excel-G Full Set (4pcs)\tPerodua Myvi\t5\t4400\t3050\tCompleted
08/12/2026\tMA-903\tJohor Bahru\tHafizuddin\tB2B Dealer\tAbsorber\tKYB RS Ultra Heavy Duty\tToyota Hilux\t4\t4720\t3280\tCompleted
12/12/2026\tMA-904\tPulau Pinang\tDaniel Tan\tTikTok Shop\tCoil Spring\tProride Sport Spring Set\tProton Saga\t6\t2760\t1860\tCompleted`;

export function SheetImporterView({
  datasetMeta,
  lang,
  activeMasterReport,
  liveSync,
  onApplyDataset,
  onApplyMasterReport,
  onApplyDailyHQEntries,
  onReloadMasterSheet,
  onResetSample,
  onExportCsv,
}: SheetImporterViewProps) {
  const [mode, setMode] = useState<ImportMode>('upload');
  const [pastedText, setPastedText] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [selectedWorkbookSheet, setSelectedWorkbookSheet] = useState<string>('');
  const [parsedGrid, setParsedGrid] = useState<ParsedSheetGrid | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});

  const tryApplyMasterText = (text: string, sourceName: string): boolean => {
    if (!onApplyMasterReport || !isMasterReportCsv(text)) return false;
    const report = parseMasterReportCsv(text, sourceName);
    onApplyMasterReport(report);
    setParsedGrid(null);
    setErrorMsg(null);
    setSuccessMsg(
      lang === 'bm'
        ? `Laporan Master "${sourceName}" berjaya dimuatkan (${report.periodLabel}).`
        : `Master Sales Report "${sourceName}" loaded (${report.periodLabel}).`
    );
    return true;
  };

  const loadGridForMapping = (grid: ParsedSheetGrid) => {
    if (grid.headers.length === 0 || grid.rows.length === 0) {
      setErrorMsg('No data rows detected. Make sure the first row has column headers followed by sales rows.');
      setParsedGrid(null);
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setParsedGrid(grid);
    setMapping(autoDetectColumnMapping(grid.headers));
  };

  const handleParsePaste = () => {
    if (!pastedText.trim()) {
      setErrorMsg('Paste rows copied from Google Sheets, Excel, or CSV first.');
      return;
    }
    setWorkbook(null);
    if (tryApplyMasterText(pastedText, 'Pasted Master Report')) return;
    const grid = parseDelimitedText(pastedText, 'Pasted Sales Sheet');
    loadGridForMapping(grid);
  };

  const extractGridFromWorkbookSheet = (wb: XLSX.WorkBook, sheetName: string, fileName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const csvCandidate = XLSX.utils.sheet_to_csv(ws);
    if (tryApplyMasterText(csvCandidate, `${fileName} (${sheetName})`)) {
      return;
    }
    const raw2d = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const nonEmpty = raw2d.filter((row) => Array.isArray(row) && row.some((c) => String(c).trim() !== ''));
    if (nonEmpty.length < 2) {
      setErrorMsg(`Sheet tab "${sheetName}" does not contain enough rows.`);
      return;
    }
    const headers = nonEmpty[0].map((h, i) => String(h || '').trim() || `Column ${i + 1}`);
    const rows = nonEmpty.slice(1).map((row) => {
      const cells = headers.map((_, idx) => {
        const val = row[idx];
        return val === undefined || val === null ? '' : String(val).trim();
      });
      return cells;
    });
    loadGridForMapping({
      headers,
      rows,
      sourceName: `${fileName} (${sheetName})`,
      sheetNames: wb.SheetNames,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt') || !lower.includes('.')) {
        const text = await file.text();
        setWorkbook(null);
        if (tryApplyMasterText(text, file.name)) return;
        loadGridForMapping(parseDelimitedText(text, file.name));
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) {
          setErrorMsg('No worksheets found inside this Excel file.');
          return;
        }
        // If workbook contains Data Daily Sales Report HQ, auto-populate Workshop & Leads too
        if (onApplyDailyHQEntries) {
          const hqTab = wb.SheetNames.find((n) => /daily.*sales.*report.*hq|daily.*hq/i.test(n));
          if (hqTab && wb.Sheets[hqTab]) {
            const raw2d = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[hqTab], { header: 1, defval: '' });
            const parsedHQ = parseDailyHQRows(
              raw2d.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
            );
            if (parsedHQ.length > 0) {
              onApplyDailyHQEntries(parsedHQ, `${file.name} (${hqTab})`);
            }
          }
        }
        setWorkbook(wb);
        setSelectedWorkbookSheet(firstSheet);
        extractGridFromWorkbookSheet(wb, firstSheet, file.name);
      }
    } catch {
      setErrorMsg('Could not read this file. Please upload a valid .xlsx, .xls, or .csv spreadsheet.');
    }
  };

  const handleFetchGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrl.trim()) {
      setErrorMsg('Enter your Google Sheets URL first.');
      return;
    }
    setIsLoadingUrl(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/fetch-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sheetUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to fetch Google Sheet.');
        return;
      }
      setWorkbook(null);
      if (tryApplyMasterText(data.csv, 'Google Sheets Master Import')) return;
      loadGridForMapping(parseDelimitedText(data.csv, 'Google Sheets Import'));
    } catch {
      setErrorMsg('Unable to reach server proxy. Try copying the rows and using Paste Sheet.');
    } finally {
      setIsLoadingUrl(false);
    }
  };

  const previewResult = parsedGrid ? materializeSheetRecords(parsedGrid, mapping) : null;

  const handleApplyToDashboard = () => {
    if (!parsedGrid || !previewResult) return;

    if (onApplyDailyHQEntries && isDailyHQSheet(parsedGrid.headers, parsedGrid.sourceName)) {
      const parsedHQ = parseDailyHQRows([parsedGrid.headers, ...parsedGrid.rows]);
      if (parsedHQ.length > 0) {
        onApplyDailyHQEntries(parsedHQ, parsedGrid.sourceName);
        if (previewResult.records.length === 0) {
          setSuccessMsg(
            `Imported ${parsedHQ.length} Workshop & Leads rows from "${parsedGrid.sourceName}".`
          );
          return;
        }
      }
    }

    if (previewResult.records.length === 0) {
      setErrorMsg('0 valid sales rows were generated. Check that Product or Total Sales columns are mapped.');
      return;
    }
    const meta: DatasetMeta = {
      sourceName: parsedGrid.sourceName,
      importedAt: new Date().toISOString(),
      isSample: false,
      rowCount: previewResult.records.length,
      hasCostData: previewResult.hasCostData,
      currency: 'RM',
    };
    onApplyDataset(previewResult.records, meta);
    setSuccessMsg(
      `Imported ${previewResult.records.length} sales records from "${parsedGrid.sourceName}". Dashboard updated.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Live 6-Tab Google Sheets Auto-Read Sync */}
      {liveSync && (
        <GoogleSheetsSyncPanel
          lang={lang}
          user={liveSync.user}
          hasToken={liveSync.hasToken}
          isSigningIn={liveSync.isSigningIn}
          isSyncing={liveSync.isSyncing}
          authError={liveSync.authError}
          syncError={liveSync.syncError}
          sheetUrl={liveSync.sheetUrl}
          autoSyncInterval={liveSync.autoSyncInterval}
          lastSyncedMultiTab={liveSync.lastSyncedMultiTab}
          tallyCheck={liveSync.tallyCheck}
          onChangeSheetUrl={liveSync.onChangeSheetUrl}
          onChangeAutoSync={liveSync.onChangeAutoSync}
          onGoogleSignIn={liveSync.onGoogleSignIn}
          onGoogleSignOut={liveSync.onGoogleSignOut}
          onSyncNow={liveSync.onSyncNow}
        />
      )}

      {/* Active Dataset Summary Banner */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {lang === 'bm' ? 'Sumber Data Aktif' : 'Active Data Source'}
          </div>
          <div className="text-base font-semibold text-slate-900 mt-0.5 flex flex-wrap items-center gap-2">
            <span>{activeMasterReport ? activeMasterReport.sourceName : datasetMeta.sourceName}</span>
            <span className="text-xs font-normal text-slate-500">
              {activeMasterReport
                ? `· ${activeMasterReport.periodLabel} · ${activeMasterReport.b2bGrowth.accounts.length} B2B accounts`
                : ''}
              {!datasetMeta.isSample
                ? ` · ${datasetMeta.rowCount.toLocaleString('en-MY')} Data 1 rows`
                : ''}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onReloadMasterSheet && (
            <button
              type="button"
              onClick={() => {
                onReloadMasterSheet();
                setParsedGrid(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'bm' ? 'Muat Semula Master' : 'Reload Bundled Master'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExportCsv}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Download Current CSV
          </button>
          {!datasetMeta.isSample && (
            <button
              type="button"
              onClick={() => {
                onResetSample();
                setParsedGrid(null);
                setSuccessMsg('Restored Mr. Absorber sample Data 1 dataset.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Sample</span>
            </button>
          )}
        </div>
      </div>

      {/* Import Source Selector */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {lang === 'bm'
                ? 'Import Data Sheet Jualan Mr. Absorber'
                : 'Import Your Mr. Absorber Sales Sheet'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Supports Google Sheets copy-paste, Excel (.xlsx/.xls), CSV files, or public Google Sheets links.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'paste'}
              onClick={() => setMode('paste')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'paste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Paste Sheet</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'upload'}
              onClick={() => setMode('upload')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload Excel / CSV</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'url'}
              onClick={() => setMode('url')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Google Sheet URL</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'paste' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="paste-sheet-area" className="text-xs font-medium text-slate-700">
                Select cells in Google Sheets / Excel (including header row), copy, and paste below:
              </label>
              <button
                type="button"
                onClick={() => {
                  setPastedText(EXAMPLE_TSV);
                  setErrorMsg(null);
                }}
                className="text-xs font-medium text-red-600 hover:underline"
              >
                Fill Example Rows
              </button>
            </div>
            <textarea
              id="paste-sheet-area"
              rows={7}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Tarikh&#9;Cawangan&#9;Staff&#9;Produk&#9;Kuantiti&#9;Jumlah (RM)&#9;Status..."
              className="w-full p-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600 bg-slate-50/50"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleParsePaste}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                Preview & Map Columns
              </button>
            </div>
          </div>
        )}

        {mode === 'upload' && (
          <div className="space-y-3">
            <label
              htmlFor="sheet-file-input"
              className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-8 cursor-pointer hover:border-red-500 hover:bg-slate-50/60 transition-colors text-center"
            >
              <FileSpreadsheet className="w-8 h-8 text-slate-400 mb-2" aria-hidden="true" />
              <span className="text-sm font-medium text-slate-800">
                Choose an Excel (.xlsx, .xls) or CSV (.csv, .tsv) file
              </span>
              <span className="text-xs text-slate-500 mt-1">
                First row should contain column headers. Processed locally in your browser.
              </span>
              <input
                id="sheet-file-input"
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {workbook && workbook.SheetNames.length > 1 && (
              <div className="flex items-center gap-3 text-xs">
                <label htmlFor="workbook-tab-select" className="font-medium text-slate-700">
                  Worksheet Tab:
                </label>
                <select
                  id="workbook-tab-select"
                  value={selectedWorkbookSheet}
                  onChange={(e) => {
                    const nextTab = e.target.value;
                    setSelectedWorkbookSheet(nextTab);
                    extractGridFromWorkbookSheet(workbook, nextTab, parsedGrid?.sourceName.split(' (')[0] || 'Workbook');
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  {workbook.SheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {mode === 'url' && (
          <form onSubmit={handleFetchGoogleSheet} className="space-y-3">
            <label htmlFor="google-sheet-url" className="block text-xs font-medium text-slate-700">
              Paste your Google Sheets link (sharing set to &ldquo;Anyone with the link can view&rdquo;):
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="google-sheet-url"
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 min-w-[260px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
              <button
                type="submit"
                disabled={isLoadingUrl}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {isLoadingUrl ? 'Fetching...' : 'Fetch Sheet'}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Tip: If your sheet is restricted to company emails only, select all rows in Google Sheets (Ctrl/Cmd+A, Ctrl/Cmd+C) and use the &ldquo;Paste Sheet&rdquo; tab instead.
            </p>
          </form>
        )}
      </div>

      {/* Column Mapping & Preview */}
      {parsedGrid && previewResult && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Column Mapping & Preview ({previewResult.records.length} valid rows)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-detected {parsedGrid.headers.length} columns · {previewResult.skippedRows} empty/summary rows skipped
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyToDashboard}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap"
            >
              Apply Sheet Data ({previewResult.records.length} rows)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FIELD_DEFINITIONS.map((def) => (
              <div key={def.key}>
                <label
                  htmlFor={`map-${def.key}`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {def.label}
                  {def.required ? ' *' : ''}
                </label>
                <select
                  id={`map-${def.key}`}
                  value={mapping[def.key] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMapping((prev) => ({
                      ...prev,
                      [def.key]: val === '' ? null : Number(val),
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                >
                  <option value="">— Not mapped —</option>
                  {parsedGrid.headers.map((header, idx) => (
                    <option key={`${header}-${idx}`} value={idx}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {/* Live Preview of Normalized Rows */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-3">Date</th>
                  <th className="text-left py-2 px-3">Branch</th>
                  <th className="text-left py-2 px-3">Staff</th>
                  <th className="text-left py-2 px-3">Product</th>
                  <th className="text-right py-2 px-3">Qty</th>
                  <th className="text-right py-2 px-3">Sales (RM)</th>
                  <th className="text-left py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewResult.records.slice(0, 5).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-mono text-slate-700">{r.date}</td>
                    <td className="py-2 px-3 text-slate-700">{r.branch}</td>
                    <td className="py-2 px-3 text-slate-700">{r.salesperson}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{r.product}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.qty}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                      {formatRM(r.revenue, 2)}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

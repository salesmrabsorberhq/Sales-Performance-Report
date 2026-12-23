import type { MasterSalesReport } from '../types/masterReport';
import { isMasterReportCsv, parseMasterReportCsv } from './masterReportParser';
import {
  combineTabsPayload,
  extractSpreadsheetId,
  matchTargetTab,
  TARGET_REPORT_TABS,
  type MultiTabParseResult,
} from './multiTabSheetsParser';

export class GoogleSheetsAuthError extends Error {
  constructor(message = 'Google session expired. Please sign in again to sync.') {
    super(message);
    this.name = 'GoogleSheetsAuthError';
  }
}

interface SpreadsheetMetadataResponse {
  properties?: { title?: string };
  sheets?: { properties?: { sheetId?: number; title?: string } }[];
}

interface BatchGetResponse {
  valueRanges?: { range?: string; values?: string[][] }[];
}

function escapeSheetTitleForA1(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

function rowsToCsv(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell ?? '');
          if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
          }
          return s;
        })
        .join(',')
    )
    .join('\n');
}

export function findDashboardSalesTab(availableTitles: string[]): string | null {
  const trimmed = availableTitles.map((t) => ({ raw: t, norm: t.trim().toLowerCase() }));
  const exactDashboard = trimmed.find((t) => t.norm === 'dashboard sales');
  if (exactDashboard) return exactDashboard.raw;

  const partialDashboard = trimmed.find(
    (t) => t.norm.includes('dashboard sales') || t.norm.includes('sales dashboard')
  );
  if (partialDashboard) return partialDashboard.raw;

  const masterFallback = trimmed.find((t) =>
    /master|sales performance report|summary/i.test(t.raw)
  );
  return masterFallback ? masterFallback.raw : null;
}

export interface LiveGoogleSheetSyncPayload {
  spreadsheetId: string;
  spreadsheetTitle: string;
  multiTab: MultiTabParseResult;
  masterReport: MasterSalesReport | null;
  dashboardTabTitle: string | null;
  availableTabTitles: string[];
}

export async function fetchLiveSalesPerformanceSheet(
  sheetUrlOrId: string,
  accessToken: string
): Promise<LiveGoogleSheetSyncPayload> {
  const spreadsheetId = extractSpreadsheetId(sheetUrlOrId);
  if (!spreadsheetId) {
    throw new Error('Link atau ID Google Sheet tidak sah.');
  }

  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties(sheetId,title)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (metaRes.status === 401) {
    throw new GoogleSheetsAuthError();
  }
  if (metaRes.status === 403 || metaRes.status === 404) {
    throw new Error(
      'Tidak dapat membuka Google Sheet ini. Pastikan akaun Google anda mempunyai akses ke fail tersebut.'
    );
  }
  if (!metaRes.ok) {
    throw new Error(`Ralat Google Sheets API (${metaRes.status}).`);
  }

  const meta = (await metaRes.json()) as SpreadsheetMetadataResponse;
  const spreadsheetTitle = meta.properties?.title || 'Sales Performance Report';
  const availableTabTitles = (meta.sheets ?? [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);

  // Match the 6 requested raw data tabs
  const tabsToFetch = new Set<string>();
  for (const spec of TARGET_REPORT_TABS) {
    const matched = matchTargetTab(availableTabTitles, spec);
    if (matched) tabsToFetch.add(matched);
  }

  // Also match "Dashboard Sales" (or fallback Master/Summary) tab so Overview can tally directly against it
  const dashboardTabTitle = findDashboardSalesTab(availableTabTitles);
  if (dashboardTabTitle) {
    tabsToFetch.add(dashboardTabTitle);
  }

  const orderedTitles = Array.from(tabsToFetch);
  const tabValuesByTitle: Record<string, string[][]> = {};

  if (orderedTitles.length > 0) {
    const rangesQuery = orderedTitles
      .map((title) => `ranges=${encodeURIComponent(escapeSheetTitleForA1(title))}`)
      .join('&');

    const batchRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchGet?${rangesQuery}&valueRenderOption=FORMATTED_VALUE`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (batchRes.status === 401) {
      throw new GoogleSheetsAuthError();
    }
    if (!batchRes.ok) {
      throw new Error(`Gagal membaca tab Google Sheets (${batchRes.status}).`);
    }

    const batchData = (await batchRes.json()) as BatchGetResponse;
    const ranges = batchData.valueRanges ?? [];
    orderedTitles.forEach((title, idx) => {
      tabValuesByTitle[title] = ranges[idx]?.values ?? [];
    });
  }

  const multiTab = combineTabsPayload(spreadsheetTitle, tabValuesByTitle);

  let masterReport: MasterSalesReport | null = null;
  if (dashboardTabTitle && tabValuesByTitle[dashboardTabTitle]?.length) {
    const masterCsv = rowsToCsv(tabValuesByTitle[dashboardTabTitle]);
    if (isMasterReportCsv(masterCsv)) {
      masterReport = parseMasterReportCsv(masterCsv, `${spreadsheetTitle} (${dashboardTabTitle})`);
    }
  }

  return {
    spreadsheetId,
    spreadsheetTitle,
    multiTab,
    masterReport,
    dashboardTabTitle,
    availableTabTitles,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineTabsPayload,
  extractSpreadsheetId,
  matchTargetTab,
  TARGET_REPORT_TABS,
} from './multiTabSheetsParser.ts';
import { computeSalesAnalytics } from './salesAnalytics.ts';
import type { DashboardFilters, TargetConfig } from '../types/sales.ts';

test('extractSpreadsheetId parses standard Google Sheets URLs and raw IDs', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1AbCDefGhIjkLmNoPqRsTuVwXyZ_0123456789/edit#gid=0'),
    '1AbCDefGhIjkLmNoPqRsTuVwXyZ_0123456789'
  );
  assert.equal(extractSpreadsheetId('1AbCDefGhIjkLmNoPqRsTuVwXyZ_0123456789'), '1AbCDefGhIjkLmNoPqRsTuVwXyZ_0123456789');
  assert.equal(extractSpreadsheetId('not-a-valid-url'), null);
});

test('matches all 6 requested tabs including Data TiktTok variant and filters by custom dates', () => {
  const available = [
    'Master Summary',
    'Data TiktTok',
    'Data Shopee PRV',
    'Data Shopee Mr. Absorber Team',
    'Data Shopee Proexpert',
    'Data 1',
    'Data Daily Sales Report HQ',
  ];

  for (const spec of TARGET_REPORT_TABS) {
    assert.ok(matchTargetTab(available, spec), `Should match tab ${spec.expectedName}`);
  }

  const payload = combineTabsPayload('Sales Performance Report 2026', {
    'Data TiktTok': [
      ['Order ID', 'Created Time', 'Product Name', 'Quantity', 'Order Amount', 'Order Status'],
      ['TT-101', '05/12/2026 10:15:00', 'Proexpert Absorber Set', '2', 'RM 1,250.00', 'Completed'],
      ['TT-102', '16/12/2026 14:30:00', 'Sport Spring Saga', '1', 'RM 480.00', 'Completed'],
    ],
    'Data Shopee PRV': [
      ['Order SN', 'Order Creation Time', 'Product Name', 'Quantity', 'Grand Total', 'Order Status'],
      ['SP-201', '2026-12-10 09:00', 'KYB RS Ultra Front', '2', '890.00', 'Completed'],
    ],
    'Data Shopee Mr. Absorber Team': [
      ['Order SN', 'Order Creation Time', 'Product Name', 'Quantity', 'Total Amount', 'Order Status'],
      ['TM-301', '2026-12-12 11:20', 'Proxist Absorber Myvi', '1', '640.00', 'Completed'],
    ],
    'Data Shopee Proexpert': [
      ['Order SN', 'Order Creation Time', 'Product Name', 'Quantity', 'Total Amount', 'Order Status'],
      ['PE-401', '2026-12-15 16:00', 'Proexpert Heavy Duty', '1', '720.00', 'Cancelled'],
    ],
    'Data 1': [
      ['Tarikh', 'Dealer', 'Salesperson', 'Item', 'Kuantiti', 'Jumlah (RM)', 'Status'],
      ['08/12/2026', 'Nz Generation Enterprise', 'Mohd Jeffri Shaari', 'Bulk Absorber Order', '10', '5500.00', 'Completed'],
    ],
    'Data Daily Sales Report HQ': [
      ['Date', 'Branch', 'Staff', 'Service', 'Qty', 'Total Sales', 'Status'],
      ['2026-12-14', 'HQ Workshop', 'Mohd Redzwan', 'Installation Proexpert', '2', '1800.00', 'Completed'],
    ],
  });

  assert.equal(payload.tabSummaries.filter((t) => t.found).length, 6);
  assert.equal(payload.records.length, 7);
  assert.equal(payload.data1Found, true);
  assert.equal(payload.data1Records.length, 1);
  assert.equal(payload.data1Records[0].revenue, 5500);

  // Test custom date range 2026-12-08 to 2026-12-14 across combined records
  const customFilters: DashboardFilters = {
    datePreset: 'custom',
    startDate: '2026-12-08',
    endDate: '2026-12-14',
    branch: 'all',
    channel: 'all',
    category: 'all',
    salesperson: 'all',
    status: 'all',
    search: '',
  };
  const targets: TargetConfig = {
    monthlyTarget: 100000,
    branchTargets: {},
    salespersonTargets: {},
  };

  const analytics = computeSalesAnalytics(payload.records, customFilters, targets);
  // Expect SP-201 (890, Dec 10) + TM-301 (640, Dec 12) + Data 1 (5500, Dec 08) + HQ (1800, Dec 14) = 8830
  assert.equal(analytics.kpis.totalRevenue, 8830);
  assert.equal(analytics.kpis.completedOrders, 4);
});

import fs from 'node:fs';
import path from 'node:path';
import { findDashboardSalesTab } from './googleSheetsApi.ts';
import { mapTabColumns } from './multiTabSheetsParser.ts';
import { parseMasterReportCsv } from './masterReportParser.ts';
import { reconcileData1WithDashboardSales } from './salesAnalytics.ts';
import { normalizeSheetDate } from './sheetParser.ts';

test('findDashboardSalesTab prioritizes Dashboard Sales over generic Summary/Master tabs', () => {
  assert.equal(
    findDashboardSalesTab(['Data 1', 'Summary', 'Dashboard Sales', 'Data TiktTok']),
    'Dashboard Sales'
  );
  assert.equal(
    findDashboardSalesTab(['Data 1', 'Sales Performance Report 2026']),
    'Sales Performance Report 2026'
  );
});

test('mapTabColumns does not confuse Total Qty with Amount (RM) revenue column', () => {
  const mapping = mapTabColumns(['Tarikh', 'Total Qty', 'Amount (RM)', 'Division', 'SA Name', 'Status']);
  assert.equal(mapping.date, 0);
  assert.equal(mapping.qty, 1);
  assert.equal(mapping.revenue, 2);
  assert.equal(mapping.channel, 3);
  assert.equal(mapping.salesperson, 4);
  assert.equal(mapping.status, 5);
});

test('normalizeSheetDate parses MMM DD, YYYY and rejects bare Month Year summary labels', () => {
  assert.equal(normalizeSheetDate('Dec 16, 2026', ''), '2026-12-16');
  assert.equal(normalizeSheetDate('December 2026', ''), '');
  assert.equal(normalizeSheetDate('Total', ''), '');
});

test('Overview Data 1 isolates from duplicate channel tabs and tallies 100% with Dashboard Sales', () => {
  const csv = fs.readFileSync(
    path.resolve(process.cwd(), 'public/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6'),
    'utf8'
  );
  const dashboardReport = parseMasterReportCsv(csv, 'Dashboard Sales');

  // Construct Data 1 summing exactly to dashboardReport.totalSales (1,137,286.04) in 01/12/2026 - 16/12/2026,
  // plus a Cancelled row, a Deposit (Pending) row included in Dashboard Sales, an out-of-period row,
  // and duplicate channel rows in Shopee/TikTok tabs that must NOT inflate Data 1 Overview.
  const payload = combineTabsPayload('Sales Performance Report 2026', {
    'Data TiktTok': [
      ['Order ID', 'Created Time', 'Product Name', 'Quantity', 'Order Amount', 'Order Status'],
      ['TT-DUP-1', '05/12/2026', 'TikTok Duplicate Row', '1', '317480.00', 'Completed'],
    ],
    'Data 1': [
      ['Date', 'Dealer', 'Division', 'Salesperson', 'Item', 'Total Qty', 'Amount (RM)', 'Status'],
      ['01/12/2026', 'Biyami Sunway', 'Sales Dealer (B2B)', 'Mohammad Hanif', 'Absorber Stock', '20', '667716.48', 'Completed'],
      ['10/12/2026', 'TikTok + Shopee Consolidated', 'Sales Online (B2C)', 'Amirul Hakim', 'Online Batch', '40', '397722.56', 'Deposit'],
      ['16/12/2026', 'Walk-In HQ', 'Sales Offline (B2C)', 'Mohd Redzwan', 'Workshop Service', '12', '71847.00', 'Completed'],
      ['12/12/2026', 'Cancelled Order', 'Sales Online (B2C)', 'Amirul Hakim', 'Cancelled Item', '1', '9999.00', 'Cancelled'],
      ['25/11/2026', 'Nov Carryover', 'Sales Dealer (B2B)', 'Mohd Jeffri Shaari', 'Nov Order', '5', '50000.00', 'Completed'],
      ['Total', '', '', '', '', '78', '1197285.04', ''],
    ],
  });

  const tally = reconcileData1WithDashboardSales(payload.data1Records, dashboardReport, 'Dashboard Sales');
  assert.ok(tally);
  assert.equal(tally.dashboardStartDate, '2026-12-01');
  assert.equal(tally.dashboardEndDate, '2026-12-16');
  assert.equal(tally.inclusionMode, 'all_active');
  assert.equal(tally.isTallied, true);
  assert.ok(Math.abs(tally.data1TotalSales - 1137286.04) < 0.01);

  const analytics = computeSalesAnalytics(
    payload.data1Records,
    {
      datePreset: 'custom',
      startDate: tally.dashboardStartDate!,
      endDate: tally.dashboardEndDate!,
      branch: 'all',
      channel: 'all',
      category: 'all',
      salesperson: 'all',
      status: 'all',
      search: '',
    },
    { monthlyTarget: 1500000, branchTargets: {}, salespersonTargets: {} },
    'auto',
    tally.inclusionMode
  );

  assert.ok(Math.abs(analytics.kpis.totalRevenue - dashboardReport.totalSales) < 0.01);
});

test('Data 1 separates RM 11,110.00 Claim & Warranty + Marketing from raw RM 1,148,396.04 to tally RM 1,137,286.04', () => {
  const csv = fs.readFileSync(
    path.resolve(process.cwd(), 'public/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6'),
    'utf8'
  );
  const dashboardReport = parseMasterReportCsv(csv, 'Dashboard Sales');

  const payload = combineTabsPayload('Sales Performance Report 2026', {
    'Data 1': [
      ['Date', 'Dealer', 'Division', 'Category', 'Salesperson', 'Item', 'Total Qty', 'Amount (RM)', 'Status'],
      ['01/12/2026', 'Biyami Sunway', 'Sales Dealer (B2B)', 'Branch', 'Mohammad Hanif', 'Absorber Stock', '20', '667716.48', 'Completed'],
      ['10/12/2026', 'TikTok Shop', 'Sales Online (B2C)', 'E-Commerce', 'Amirul Hakim', 'Online Batch', '40', '397722.56', 'Completed'],
      ['16/12/2026', 'Walk-In HQ', 'Sales Offline (B2C)', 'Workshop', 'Mohd Redzwan', 'Workshop Service', '12', '71847.00', 'Completed'],
      ['11/12/2026', 'Internal Promo', 'Sales Online (B2C)', 'Marketing', 'Amirul Hakim', 'Marketing Free Gift / Ads', '5', '7230.00', 'Completed'],
      ['14/12/2026', 'Customer Claim', 'Sales Offline (B2C)', 'Claim & Warranty', 'Mohd Redzwan', 'Warranty Replacement Unit', '4', '3880.00', 'Completed'],
    ],
  });

  const nonSalesRows = payload.data1Records.filter((r) => r.isNonSales);
  assert.equal(nonSalesRows.length, 2);
  assert.equal(nonSalesRows[0].nonSalesCategory, 'Marketing');
  assert.equal(nonSalesRows[1].nonSalesCategory, 'Claim & Warranty');

  const data1Summary = payload.tabSummaries.find((s) => s.specId === 'data_1');
  assert.ok(data1Summary);
  assert.ok(Math.abs(data1Summary.totalRevenue - 1137286.04) < 0.01);
  assert.ok(Math.abs(data1Summary.nonSalesRevenue - 11110) < 0.01);
  assert.equal(data1Summary.nonSalesCount, 2);

  const tally = reconcileData1WithDashboardSales(payload.data1Records, dashboardReport, 'Dashboard Sales');
  assert.ok(tally);
  assert.ok(Math.abs(tally.rawActiveData1Total - 1148396.04) < 0.01);
  assert.ok(Math.abs(tally.data1TotalSales - 1137286.04) < 0.01);
  assert.ok(Math.abs(tally.nonSalesSummary.total - 11110) < 0.01);
  assert.ok(Math.abs(tally.nonSalesSummary.marketing - 7230) < 0.01);
  assert.ok(Math.abs(tally.nonSalesSummary.claimWarranty - 3880) < 0.01);
  assert.equal(tally.isTallied, true);

  const analytics = computeSalesAnalytics(
    payload.data1Records,
    {
      datePreset: 'custom',
      startDate: '2026-12-01',
      endDate: '2026-12-16',
      branch: 'all',
      channel: 'all',
      category: 'all',
      salesperson: 'all',
      status: 'all',
      search: '',
    },
    { monthlyTarget: 1500000, branchTargets: {}, salespersonTargets: {} },
    'auto',
    tally.inclusionMode
  );

  assert.ok(Math.abs(analytics.kpis.totalRevenue - 1137286.04) < 0.01);
  assert.ok(Math.abs(analytics.nonSales.total - 11110) < 0.01);
  assert.ok(Math.abs(analytics.byDivision.b2b - 667716.48) < 0.01);
  assert.ok(Math.abs(analytics.byDivision.b2cOnline - 397722.56) < 0.01);
  assert.ok(Math.abs(analytics.byDivision.b2cOffline - 71847.00) < 0.01);
});


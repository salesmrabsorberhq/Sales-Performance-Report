import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoDetectColumnMapping,
  materializeSheetRecords,
  normalizeOrderStatus,
  normalizeSheetDate,
  parseCurrencyNumber,
  parseDelimitedText,
  recordsToCsv,
} from './sheetParser';
import { computeSalesAnalytics } from './salesAnalytics';
import type { DashboardFilters, TargetConfig } from '../types/sales';

test('parseCurrencyNumber handles RM formatting, commas, and parentheses', () => {
  assert.equal(parseCurrencyNumber('RM 1,250.50'), 1250.5);
  assert.equal(parseCurrencyNumber('MYR 480'), 480);
  assert.equal(parseCurrencyNumber('(320.00)'), -320);
  assert.equal(parseCurrencyNumber('1.250,50'), 1250.5);
});

test('normalizeSheetDate handles ISO, Malaysian DD/MM/YYYY, named months, and Excel serials', () => {
  assert.equal(normalizeSheetDate('2026-12-17'), '2026-12-17');
  assert.equal(normalizeSheetDate('17/12/2026'), '2026-12-17');
  assert.equal(normalizeSheetDate('05-Dec-2026'), '2026-12-05');
  assert.equal(normalizeSheetDate('14 Disember 2026'), '2026-12-14');
  // Excel serial 46000 -> 2025-12-09
  assert.equal(normalizeSheetDate(46000), '2025-12-09');
});

test('parseDelimitedText parses pasted Google Sheets TSV and quoted CSV properly', () => {
  const tsv = [
    'Tarikh\tCawangan\tNama Staff\tProduk\tKuantiti\tJumlah (RM)\tStatus',
    '15/12/2026\tShah Alam HQ\tAiman\tKYB Excel-G\t2\tRM 1,760.00\tCompleted',
    '16/12/2026\tBangi\tFarah\tProride Spring\t1\tRM 460.00\tBatal',
  ].join('\n');

  const grid = parseDelimitedText(tsv, 'Test TSV');
  assert.equal(grid.headers.length, 7);
  assert.equal(grid.rows.length, 2);

  const mapping = autoDetectColumnMapping(grid.headers);
  assert.equal(mapping.date, 0);
  assert.equal(mapping.branch, 1);
  assert.equal(mapping.salesperson, 2);
  assert.equal(mapping.product, 3);
  assert.equal(mapping.qty, 4);
  assert.equal(mapping.revenue, 5);
  assert.equal(mapping.status, 6);

  const { records, hasCostData } = materializeSheetRecords(grid, mapping);
  assert.equal(records.length, 2);
  assert.equal(hasCostData, false);
  assert.equal(records[0].date, '2026-12-15');
  assert.equal(records[0].revenue, 1760);
  assert.equal(records[1].status, 'Cancelled');
});

test('normalizeOrderStatus maps Malay and English statuses', () => {
  assert.equal(normalizeOrderStatus('Selesai'), 'Completed');
  assert.equal(normalizeOrderStatus('Belum Bayar'), 'Pending');
  assert.equal(normalizeOrderStatus('Batal'), 'Cancelled');
  assert.equal(normalizeOrderStatus('Refund'), 'Refunded');
});

test('computeSalesAnalytics excludes cancelled orders from revenue and calculates margins & targets', () => {
  const csv = [
    'Date,Branch,Salesperson,Channel,Category,Product,Qty,Revenue,Cost,Status',
    '2026-12-01,Shah Alam,Aiman,Walk-In,Absorber,KYB Set,2,2000,1200,Completed',
    '2026-12-05,Bangi,Farah,Shopee,Coil Spring,Proride,1,500,300,Completed',
    '2026-12-08,Shah Alam,Aiman,Walk-In,Absorber,Monroe,1,1000,700,Cancelled',
    '2026-11-15,Shah Alam,Aiman,Walk-In,Absorber,KYB Set,1,1000,600,Completed',
  ].join('\n');

  const grid = parseDelimitedText(csv, 'Analytics Test');
  const mapping = autoDetectColumnMapping(grid.headers);
  const { records } = materializeSheetRecords(grid, mapping);

  const filters: DashboardFilters = {
    datePreset: 'this_month',
    startDate: '',
    endDate: '',
    branch: 'all',
    channel: 'all',
    category: 'all',
    salesperson: 'all',
    status: 'all',
    search: '',
  };

  const targets: TargetConfig = {
    monthlyTarget: 5000,
    branchTargets: { 'Shah Alam': 3000, Bangi: 2000 },
    salespersonTargets: { Aiman: 3000, Farah: 2000 },
  };

  const analytics = computeSalesAnalytics(records, filters, targets);

  assert.equal(analytics.kpis.totalRevenue, 2500);
  assert.equal(analytics.kpis.cancelledRevenue, 1000);
  assert.equal(analytics.kpis.completedOrders, 2);
  assert.equal(analytics.kpis.cancelledOrders, 1);
  assert.equal(analytics.kpis.totalUnits, 3);
  assert.equal(analytics.kpis.grossProfit, 1000);
  assert.equal(analytics.kpis.profitMarginPct, 40);
  assert.equal(analytics.kpis.targetAttainmentPct, 50);
  assert.equal(analytics.byBranch[0].name, 'Shah Alam');
  assert.equal(analytics.byBranch[0].revenue, 2000);

  const exportedCsv = recordsToCsv(records);
  assert.ok(exportedCsv.includes('KYB Set'));
});

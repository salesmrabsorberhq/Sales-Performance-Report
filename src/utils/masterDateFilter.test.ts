import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { parseMasterReportCsv } from './masterReportParser.ts';
import { resolveMasterDateRange } from './masterDateFilter.ts';

const MASTER_CSV_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6'
);

test('resolveMasterDateRange filters full year vs custom month ranges accurately', () => {
  const csv = fs.readFileSync(MASTER_CSV_PATH, 'utf8');
  const report = parseMasterReportCsv(csv, 'Master.csv');

  const allDates = resolveMasterDateRange(report, 'all', '', '');
  assert.equal(allDates.isFiltered, false);
  assert.equal(allDates.selectedMonthIndices.length, 12);
  assert.ok(Math.abs(allDates.total2026 - report.monthly2026Total) < 0.01);

  const customQ2Q3 = resolveMasterDateRange(report, 'custom', '2026-04-01', '2026-09-30');
  assert.equal(customQ2Q3.isFiltered, true);
  assert.equal(customQ2Q3.isPartialMonthRange, false);
  assert.deepEqual(customQ2Q3.selectedMonthIndices, [3, 4, 5, 6, 7, 8]);
  assert.ok(customQ2Q3.total2026 > 0 && customQ2Q3.total2026 < report.monthly2026Total);
  assert.equal(customQ2Q3.staffTargetPeriod.rows.length > 0, true);

  const partialMonth = resolveMasterDateRange(report, 'custom', '2026-12-01', '2026-12-16');
  assert.equal(partialMonth.isFiltered, true);
  assert.equal(partialMonth.isPartialMonthRange, true);
  assert.deepEqual(partialMonth.selectedMonthIndices, [11]);

  const lastMonth = resolveMasterDateRange(report, 'last_month', '', '');
  assert.deepEqual(lastMonth.selectedMonthIndices, [10]);
  assert.equal(lastMonth.rangeLabel, 'Nov 2026');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isMasterReportCsv, parseMasterReportCsv } from './masterReportParser.ts';

const MASTER_CSV_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6'
);

test('detects and parses complete 2026 Mr. Absorber Master Sales Performance Report', () => {
  const csv = fs.readFileSync(MASTER_CSV_PATH, 'utf8');
  assert.equal(isMasterReportCsv(csv), true);

  const report = parseMasterReportCsv(csv, 'Sales Performance Report 2026 (Master).csv');

  assert.equal(report.periodLabel, '01 Dec 2026 – 16 Dec 2026');
  assert.equal(report.totalSales, 1137286.04);

  // Divisions
  assert.equal(report.divisions.b2b.amount, 667716.48);
  assert.equal(report.divisions.b2b.sharePct, 58.71);
  assert.equal(report.divisions.b2cOnline.amount, 397722.56);
  assert.equal(report.divisions.b2cOnline.sharePct, 34.97);
  assert.equal(report.divisions.b2cOffline.amount, 71847);
  assert.equal(report.divisions.b2cOffline.sharePct, 6.32);

  // Monthly 2025 vs 2026
  assert.equal(report.monthly2025.length, 12);
  assert.equal(report.monthly2025Total, 23589910.47);
  assert.equal(report.monthly2026.length, 12);
  assert.equal(report.monthly2026Total, 23127803.77);

  // Overall Growth
  assert.equal(report.overallGrowth.summary.length, 6);
  assert.equal(report.overallGrowth.total.currentSales, 1137286.04);
  assert.equal(report.overallGrowth.total.lastMonthSales, 963490.59);
  assert.equal(report.overallGrowth.total.momPct, 18);
  assert.equal(report.overallGrowth.total.yoyPct, -5.7);
  assert.equal(report.overallGrowth.branches.length, 12);
  assert.equal(report.overallGrowth.ecommerce.length, 7);

  // B2B Directory
  assert.equal(report.b2bGrowth.summary.length, 4);
  assert.equal(report.b2bGrowth.total.currentSales, 667716.48);
  const b2bSegments = {
    Branch: report.b2bGrowth.accounts.filter((a) => a.segment === 'Branch').length,
    Franchise: report.b2bGrowth.accounts.filter((a) => a.segment === 'Franchise').length,
    'Dealer HQ': report.b2bGrowth.accounts.filter((a) => a.segment === 'Dealer HQ').length,
    Dealer: report.b2bGrowth.accounts.filter((a) => a.segment === 'Dealer').length,
  };
  assert.equal(b2bSegments.Branch, 11);
  assert.equal(b2bSegments.Franchise, 1);
  assert.ok(b2bSegments['Dealer HQ'] >= 20, `Expected Dealer HQ accounts, got ${b2bSegments['Dealer HQ']}`);
  assert.ok(b2bSegments.Dealer >= 140, `Expected Dealer accounts, got ${b2bSegments.Dealer}`);

  // Staff Monthly Trends
  assert.equal(report.staffTrends.b2bTotal.totalSales, 15401601.36);
  assert.equal(report.staffTrends.b2cOnlineTotal.totalSales, 5929955.41);
  assert.equal(report.staffTrends.b2cOfflineTotal.totalSales, 1734615);

  // Annual Target & Team Active Dealers
  assert.equal(report.annualTarget.target, 25500000);
  assert.equal(report.annualTarget.outstanding, 24362713.96);
  assert.equal(report.activeDealerTotal.dealers, 187);
  assert.equal(report.activeDealerTotal.activeDealers, 31);
  assert.equal(report.activeDealerTotal.activeRatePct, 16.58);
  assert.equal(report.activeDealerTotal.balanceTarget, 14303688.81);
  assert.equal(report.activeDealerTeams.length, 5);

  // 12-Month Target Blocks
  assert.equal(report.monthlyTargets.length, 12);
  assert.equal(report.monthlyTargets[0].monthLabel, 'January 2026');
  assert.equal(report.monthlyTargets[11].monthLabel, 'December 2026');

  // Marketplace & Retail Offline
  assert.equal(report.marketplace.monthlySales.length, 4);
  assert.equal(report.marketplace.monthlyOrders.length, 4);
  assert.equal(report.marketplace.monthlyCR.length, 4);
  assert.equal(report.marketplace.periodSummary.length, 4);
  assert.equal(report.retailOffline.monthlySales.length, 4);
  assert.equal(report.retailOffline.monthlyQty.length, 4);
  assert.equal(report.retailOffline.repConversion.length, 4);

  // Workshop & Leads
  assert.equal(report.workshopAndLeads.totalCustomerVisit, 176);
  assert.equal(report.workshopAndLeads.avgInstallTime, '—');
  assert.ok(report.workshopAndLeads.carModels.length >= 80);
  assert.ok(report.workshopAndLeads.leadStates.length >= 15);
});

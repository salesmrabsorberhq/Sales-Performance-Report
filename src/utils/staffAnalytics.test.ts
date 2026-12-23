import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseMasterReportCsv } from './masterReportParser';
import { resolveMasterDateRange } from './masterDateFilter';
import {
  computeAnnual2026Breakdown,
  computeManagementTargetOverview,
  computePersonalStaffSummary,
  DEFAULT_STAFF_PERMISSION_CONFIG,
  getAllKnownStaffNames,
  isHeadOfSalesEmail,
  matchEmailToStaffName,
  resolveStaffTabAccess,
} from './staffAnalytics';
import type { StaffGmailMapping } from '../types/staffAuth';

const MASTER_CSV_PATH = path.resolve('public/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6');
const csvText = fs.readFileSync(MASTER_CSV_PATH, 'utf8');
const report = parseMasterReportCsv(csvText, 'Master.csv');

test('computeAnnual2026Breakdown returns exact 2026 division and overall totals', () => {
  const summary = computeAnnual2026Breakdown(report);

  assert.equal(Number(summary.overallSales.toFixed(2)), 23127803.77);
  assert.equal(Number(summary.b2bSales.toFixed(2)), 15401601.36);
  assert.equal(Number(summary.b2cOnlineSales.toFixed(2)), 5929955.41);
  assert.equal(Number(summary.b2cOfflineSales.toFixed(2)), 1734615.0);
  assert.equal(summary.divisionMonthly2026.length, 12);
  assert.equal(summary.dealerActivation.totalDealers, 187);
  assert.equal(summary.dealerActivation.activeDealers, 31);
});

test('isHeadOfSalesEmail and matchEmailToStaffName identify Head of Sales and staff accurately', () => {
  const known = getAllKnownStaffNames(report);
  assert.ok(known.includes('Mohammad Hanif'));
  assert.ok(isHeadOfSalesEmail('sales.mrabsorberhq@gmail.com'));
  assert.equal(isHeadOfSalesEmail('hanif@gmail.com'), false);

  // Token heuristic matching without manual mapping
  assert.equal(
    matchEmailToStaffName('hanif.mrabsorber@gmail.com', 'Hanif', known, []),
    'Mohammad Hanif'
  );

  // Explicit Gmail mapping takes precedence
  const explicitMappings: StaffGmailMapping[] = [
    {
      email: 'staff01@gmail.com',
      staffName: 'Nazirullah Jannah',
      role: 'staff',
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
  ];
  assert.equal(
    matchEmailToStaffName('staff01@gmail.com', 'User', known, explicitMappings),
    'Nazirullah Jannah'
  );
  assert.equal(
    matchEmailToStaffName('randomuser@gmail.com', 'Random Person', known, explicitMappings),
    null
  );
});

test('computePersonalStaffSummary computes exact target, achievement, attainment, outstanding, and daily pace', () => {
  const dateSummary = resolveMasterDateRange(report, 'all', '', '');
  const summary = computePersonalStaffSummary(report, 'Mohammad Hanif', 'December 2026', dateSummary, []);

  assert.equal(summary.staffName, 'Mohammad Hanif');
  assert.ok(summary.targetRM > 0);
  assert.ok(summary.achievementRM >= 0);
  assert.equal(
    Number((summary.targetRM - summary.achievementRM).toFixed(2)),
    Number(summary.outstandingRM.toFixed(2))
  );
  assert.equal(
    Number(((summary.achievementRM / summary.targetRM) * 100).toFixed(2)),
    Number(summary.achievePct.toFixed(2))
  );
  assert.equal(summary.monthlySeries.length, 12);
  assert.ok(summary.ytdSalesRM > 0);
  assert.ok(summary.activeAccounts.length + summary.dormantAccounts.length > 0);
});

test('computeManagementTargetOverview computes yearly, monthly, and daily company targets cleanly', () => {
  const mgmt = computeManagementTargetOverview(
    report,
    [
      {
        id: 'R1',
        date: '2026-12-15',
        branch: 'HQ',
        salesperson: 'Mohammad Hanif',
        channel: 'B2B',
        category: 'Dealer',
        product: 'Absorber',
        qty: 10,
        unitPrice: 500,
        revenue: 5000,
        cost: null,
        status: 'Completed',
      },
      {
        id: 'R2',
        date: '2026-12-15',
        branch: 'HQ',
        salesperson: 'HQ',
        channel: 'Claim',
        category: 'Claim & Warranty',
        product: 'Warranty',
        qty: 1,
        unitPrice: 500,
        revenue: 500,
        cost: null,
        status: 'Completed',
        isNonSales: true,
        nonSalesCategory: 'Claim & Warranty',
      },
    ],
    [],
    'December 2026',
    true
  );

  assert.equal(mgmt.yearly.targetRM, 25500000);
  assert.equal(Number(mgmt.yearly.achievedRM.toFixed(2)), 23127803.77);
  assert.equal(mgmt.monthly.length, 12);
  assert.equal(mgmt.daily.monthLabel, 'December 2026');
  assert.equal(mgmt.daily.dailyRows.length, 1);
  assert.equal(mgmt.daily.dailyRows[0].amount, 5000);
  assert.equal(mgmt.daily.dailyRows[0].source, 'Data 1');
});

test('resolveStaffTabAccess enforces per-tajuk visibility, per-staff override, and Sales Target lock', () => {
  // Owner always gets full access including Settings
  const ownerAccess = resolveStaffTabAccess(true, true, DEFAULT_STAFF_PERMISSION_CONFIG);
  assert.ok(ownerAccess.allowedTabs.includes('settings'));
  assert.equal(ownerAccess.lockSalesTargetToOwnName, false);
  assert.equal(ownerAccess.canViewCompanyTargets, true);

  // Regular staff gets configured allowedStaffTabs only, never settings, locked to own name
  const staffAccess = resolveStaffTabAccess(false, true, {
    ...DEFAULT_STAFF_PERMISSION_CONFIG,
    allowedStaffTabs: ['sales-target', 'b2b', 'workshop'],
    lockSalesTargetToLoggedInStaff: true,
    allowStaffViewCompanyTargets: false,
  });
  assert.deepEqual(staffAccess.allowedTabs, ['sales-target', 'b2b', 'workshop']);
  assert.equal(staffAccess.canAccessSettings, false);
  assert.equal(staffAccess.lockSalesTargetToOwnName, true);
  assert.equal(staffAccess.canViewCompanyTargets, false);

  // Per-staff override takes precedence over global allowedStaffTabs and still blocks settings
  const overrideAccess = resolveStaffTabAccess(
    false,
    true,
    DEFAULT_STAFF_PERMISSION_CONFIG,
    {
      email: 'ali@gmail.com',
      staffName: 'Mohammad Hanif',
      role: 'staff',
      allowedTabs: ['sales-target', 'overview'],
      updatedAt: '2026-12-18T00:00:00.000Z',
    }
  );
  assert.deepEqual(overrideAccess.allowedTabs, ['sales-target', 'overview']);
  assert.equal(overrideAccess.canAccessSettings, false);
});


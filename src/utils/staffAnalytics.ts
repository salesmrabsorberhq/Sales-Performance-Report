import type { DashboardTab, SaleRecord } from '../types/sales';
import type { DailyHQEntry, MasterSalesReport, StaffTargetRow } from '../types/masterReport';
import type {
  Annual2026Summary,
  ManagementDailySalesRow,
  ManagementMonthlyTargetRow,
  ManagementTargetOverview,
  StaffAssignedAccount,
  StaffGmailMapping,
  StaffMonthlyTargetPoint,
  StaffPermissionConfig,
  StaffPersonalSummary,
} from '../types/staffAuth';
import type { MasterDateRangeSummary } from './masterDateFilter';

export const DEFAULT_HEAD_OF_SALES_EMAILS = ['sales.mrabsorberhq@gmail.com'];

export const ALL_NON_ADMIN_TABS: DashboardTab[] = [
  'overview',
  'sales-target',
  'b2b',
  'b2c',
  'workshop',
  'products',
  'transactions',
  'sheet',
];

export const DEFAULT_STAFF_PERMISSION_CONFIG: StaffPermissionConfig = {
  restrictStaffToPersonalView: true,
  allowedStaffTabs: ['sales-target', 'workshop'],
  lockSalesTargetToLoggedInStaff: true,
  allowStaffViewCompanyTargets: false,
  recommendedWidgetIds: [
    'personal_target_kpi',
    'daily_run_rate',
    'monthly_actual_vs_target',
    'assigned_b2b_accounts',
    'workshop_appointments',
  ],
};

function cleanNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bb2c\b|\bb2b\b/gi, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isIgnoredStaffLabel(name: string): boolean {
  const n = name.trim().toLowerCase();
  return !n || n === 'total' || n === 'others' || n === 'other' || n === 'unassigned';
}

export function getAllKnownStaffNames(report: MasterSalesReport): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const add = (raw: string) => {
    const trimmed = raw.trim();
    if (isIgnoredStaffLabel(trimmed)) return;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      ordered.push(trimmed);
    }
  };

  // Priority order: monthly target directory first, then trend tables & current breakdowns
  for (const block of report.monthlyTargets) {
    for (const row of block.rows) add(row.staffName);
  }
  for (const row of report.staffTrends.b2b) add(row.staffName);
  for (const row of report.staffTrends.b2cOnline) add(row.staffName);
  for (const row of report.staffTrends.b2cOffline) add(row.staffName);
  for (const row of report.retailOffline.repConversion) add(row.salesRep);

  return ordered;
}

export function isHeadOfSalesEmail(
  email: string | null | undefined,
  mappings: StaffGmailMapping[] = []
): boolean {
  if (!email) return false;
  const norm = email.trim().toLowerCase();
  if (DEFAULT_HEAD_OF_SALES_EMAILS.includes(norm)) return true;
  const explicit = mappings.find((m) => m.email.trim().toLowerCase() === norm);
  return explicit?.role === 'head_of_sales';
}

export function matchEmailToStaffName(
  email: string | null | undefined,
  displayName: string | null | undefined,
  knownStaff: string[],
  mappings: StaffGmailMapping[] = []
): string | null {
  if (!email && !displayName) return null;

  const normEmail = (email ?? '').trim().toLowerCase();
  if (normEmail) {
    const explicit = mappings.find((m) => m.email.trim().toLowerCase() === normEmail);
    if (explicit && explicit.staffName.trim()) {
      return explicit.staffName.trim();
    }
  }

  const candidateTokens = new Set<string>();
  if (normEmail.includes('@')) {
    const local = normEmail.split('@')[0];
    local
      .split(/[._\-+0-9]+/)
      .filter((t) => t.length >= 3)
      .forEach((t) => candidateTokens.add(t));
  }
  if (displayName) {
    cleanNameKey(displayName)
      .split(' ')
      .filter((t) => t.length >= 3 && !['mohd', 'mohamad', 'muhammad', 'muhamad', 'bin', 'binti'].includes(t))
      .forEach((t) => candidateTokens.add(t));
  }

  if (candidateTokens.size === 0) return null;

  let bestStaff: string | null = null;
  let bestScore = 0;

  for (const staff of knownStaff) {
    const staffTokens = cleanNameKey(staff)
      .split(' ')
      .filter((t) => t.length >= 3 && !['mohd', 'mohamad', 'muhammad', 'muhamad', 'bin', 'binti'].includes(t));
    if (staffTokens.length === 0) continue;

    let score = 0;
    for (const tok of candidateTokens) {
      if (staffTokens.includes(tok)) {
        score += 3;
      } else if (staffTokens.some((st) => st.startsWith(tok) || tok.startsWith(st))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestStaff = staff;
    }
  }

  return bestScore >= 3 ? bestStaff : null;
}

function sumStaffMonths(rows: { staffName: string; months: number[] }[], staffKey: string): number[] {
  const out = Array(12).fill(0);
  for (const row of rows) {
    if (cleanNameKey(row.staffName) === staffKey) {
      for (let i = 0; i < 12; i++) {
        out[i] += row.months[i] ?? 0;
      }
    }
  }
  return out;
}

export function computePersonalStaffSummary(
  report: MasterSalesReport,
  staffName: string,
  targetScope: string, // 'FULL_YEAR' | 'DATE_BAR_RANGE' | monthLabel like 'December 2026'
  dateSummary?: MasterDateRangeSummary,
  dailyHQEntries: DailyHQEntry[] = []
): StaffPersonalSummary {
  const staffKey = cleanNameKey(staffName);

  // Determine target, achievement, achievePct, outstandingRM, outstandingPct for chosen scope
  let periodLabel = targetScope;
  let targetRM = 0;
  let achievementRM = 0;
  let achievePct = 0;
  let outstandingRM = 0;
  let outstandingPct = 0;
  let scopedRowsForRank: StaffTargetRow[] = [];

  const aggregateTargetBlocks = (blocks: typeof report.monthlyTargets): StaffTargetRow[] => {
    const map = new Map<string, StaffTargetRow>();
    for (const b of blocks) {
      for (const r of b.rows) {
        const existing = map.get(r.staffName);
        if (existing) {
          existing.target += r.target;
          existing.achievement += r.achievement;
          existing.outstandingRM += r.outstandingRM;
        } else {
          map.set(r.staffName, { ...r });
        }
      }
    }
    return Array.from(map.values()).map((r) => {
      const rem = r.target - r.achievement;
      return {
        ...r,
        outstandingRM: rem,
        achievePct: r.target > 0 ? (r.achievement / r.target) * 100 : 0,
        outstandingPct: r.target > 0 ? (rem / r.target) * 100 : 0,
      };
    });
  };

  if (targetScope === 'DATE_BAR_RANGE' && dateSummary && dateSummary.staffTargetPeriod.rows.length > 0) {
    periodLabel = dateSummary.staffTargetPeriod.label;
    scopedRowsForRank = dateSummary.staffTargetPeriod.rows;
  } else if (targetScope === 'FULL_YEAR') {
    periodLabel = 'Full Year 2026 (Jan–Dec)';
    scopedRowsForRank = aggregateTargetBlocks(report.monthlyTargets);
  } else {
    const block =
      report.monthlyTargets.find((m) => m.monthLabel === targetScope) ??
      report.monthlyTargets[report.monthlyTargets.length - 1];
    if (block) {
      periodLabel = block.monthLabel;
      scopedRowsForRank = block.rows;
    }
  }

  const matchedTargetRow = scopedRowsForRank.find((r) => cleanNameKey(r.staffName) === staffKey);
  if (matchedTargetRow) {
    targetRM = matchedTargetRow.target;
    achievementRM = matchedTargetRow.achievement;
    outstandingRM = matchedTargetRow.target - matchedTargetRow.achievement;
    achievePct =
      matchedTargetRow.target > 0
        ? (matchedTargetRow.achievement / matchedTargetRow.target) * 100
        : matchedTargetRow.achievePct;
    outstandingPct =
      matchedTargetRow.target > 0
        ? (outstandingRM / matchedTargetRow.target) * 100
        : matchedTargetRow.outstandingPct;
  }

  // Monthly trends across all 3 divisions for this staff
  const b2bMonths = sumStaffMonths(report.staffTrends.b2b, staffKey);
  const onlineMonths = sumStaffMonths(report.staffTrends.b2cOnline, staffKey);
  const offlineMonths = sumStaffMonths(report.staffTrends.b2cOffline, staffKey);

  const ytdB2BSales = b2bMonths.reduce((s, v) => s + v, 0);
  const ytdOnlineSales = onlineMonths.reduce((s, v) => s + v, 0);
  const ytdOfflineSales = offlineMonths.reduce((s, v) => s + v, 0);
  const ytdSalesRM = ytdB2BSales + ytdOnlineSales + ytdOfflineSales;

  const divisionsActive: string[] = [];
  if (ytdB2BSales > 0) divisionsActive.push('B2B Dealer');
  if (ytdOnlineSales > 0) divisionsActive.push('B2C Online');
  if (ytdOfflineSales > 0) divisionsActive.push('B2C Offline');

  // If staff wasn't in monthlyTargets (e.g. a pure support/other rep), fallback achievement from monthly trend
  if (!matchedTargetRow) {
    if (targetScope === 'FULL_YEAR') {
      achievementRM = ytdSalesRM;
    } else if (targetScope === 'DATE_BAR_RANGE' && dateSummary) {
      achievementRM = dateSummary.selectedMonthIndices.reduce(
        (s, idx) => s + (b2bMonths[idx] ?? 0) + (onlineMonths[idx] ?? 0) + (offlineMonths[idx] ?? 0),
        0
      );
    } else {
      const mIdx = report.monthlyTargets.findIndex((m) => m.monthLabel === periodLabel);
      const idx = mIdx >= 0 ? mIdx : 11;
      achievementRM = (b2bMonths[idx] ?? 0) + (onlineMonths[idx] ?? 0) + (offlineMonths[idx] ?? 0);
    }
  }

  const monthlySeries: StaffMonthlyTargetPoint[] = report.staffTrends.months.map((shortMonth, idx) => {
    const block = report.monthlyTargets[idx];
    const tRow = block?.rows.find((r) => cleanNameKey(r.staffName) === staffKey);
    const salesFromTrend = (b2bMonths[idx] ?? 0) + (onlineMonths[idx] ?? 0) + (offlineMonths[idx] ?? 0);
    const sales = salesFromTrend > 0 ? salesFromTrend : tRow?.achievement ?? 0;
    const target = tRow?.target ?? 0;
    return {
      shortMonth,
      monthLabel: block?.monthLabel ?? `${shortMonth} 2026`,
      sales,
      target,
      achievePct: target > 0 ? (sales / target) * 100 : null,
    };
  });

  // Working days remaining in active period (from Master Sheet team summary if December 2026, else estimate 13 working days)
  const remainingWorkingDays = report.activeDealerTotal.remainingDays > 0 ? report.activeDealerTotal.remainingDays : 13;
  const dailyRunRateNeeded = outstandingRM > 0 ? outstandingRM / remainingWorkingDays : 0;

  // Motivational rank among ranked peers with target > 0
  const rankedPeers = [...scopedRowsForRank]
    .filter((r) => r.target > 0)
    .sort((a, b) => b.achievePct - a.achievePct);
  const rankIdx = rankedPeers.findIndex((r) => cleanNameKey(r.staffName) === staffKey);

  // Assigned B2B accounts
  const matchedAccounts: StaffAssignedAccount[] = report.b2bGrowth.accounts
    .filter((acc) => cleanNameKey(acc.saName) === staffKey || cleanNameKey(acc.saNew) === staffKey)
    .map((acc) => ({
      name: acc.name,
      segment: acc.segment,
      currentSales: acc.currentSales,
      lastMonthSales: acc.lastMonthSales,
      momPct: acc.momPct,
      avgOrder: acc.avgOrder,
    }))
    .sort((a, b) => b.currentSales - a.currentSales);

  const activeAccounts = matchedAccounts.filter((a) => a.currentSales > 0);
  const dormantAccounts = matchedAccounts
    .filter((a) => a.currentSales === 0)
    .sort((a, b) => b.lastMonthSales - a.lastMonthSales);

  // Retail conversion metrics if applicable
  const retailConv = report.retailOffline.repConversion.find(
    (r) => cleanNameKey(r.salesRep) === staffKey
  );

  // Workshop appointment count from live HQ entries or Master summary
  let appointmentVisitsCount = 0;
  if (dailyHQEntries.length > 0) {
    appointmentVisitsCount = dailyHQEntries.filter(
      (e) => cleanNameKey(e.staffAppointment) === staffKey
    ).length;
  } else {
    appointmentVisitsCount =
      report.workshopAndLeads.staffAppointment.find((s) => cleanNameKey(s.name) === staffKey)?.value ?? 0;
  }

  return {
    staffName,
    periodLabel,
    divisionsActive,
    targetRM,
    achievementRM,
    achievePct,
    outstandingRM,
    outstandingPct,
    ytdSalesRM,
    ytdB2BSales,
    ytdOnlineSales,
    ytdOfflineSales,
    dailyRunRateNeeded,
    remainingWorkingDays,
    teamRank: rankIdx >= 0 ? rankIdx + 1 : null,
    teamTotalRanked: rankedPeers.length,
    monthlySeries,
    activeAccounts,
    dormantAccounts,
    retailConversion: retailConv
      ? {
          salesRM: retailConv.salesRM,
          totalLeads: retailConv.totalLeads,
          totalConversion: retailConv.totalConversion,
          crPct: retailConv.crPct,
          aovRM: retailConv.aovRM,
        }
      : null,
    appointmentVisitsCount,
  };
}

export function computeAnnual2026Breakdown(
  report: MasterSalesReport,
  records: SaleRecord[] = [],
  hasLiveData1 = false
): Annual2026Summary {
  // Check if live Data 1 actually contains full-year 2026 coverage (> 10 months)
  const live2026 = records.filter(
    (r) =>
      r.date.startsWith('2026-') &&
      !r.isNonSales &&
      r.status !== 'Cancelled' &&
      r.status !== 'Refunded'
  );
  const live2026Months = new Set(live2026.map((r) => r.date.slice(0, 7)));
  const useLiveFullYear = hasLiveData1 && live2026Months.size >= 11;

  let overallSales = report.monthly2026Total;
  let b2bSales = report.staffTrends.b2bTotal.totalSales;
  let b2cOnlineSales = report.staffTrends.b2cOnlineTotal.totalSales;
  let b2cOfflineSales = report.staffTrends.b2cOfflineTotal.totalSales;
  let sourceNote = 'Dashboard Sales (Jan–Dec 2026)';

  if (useLiveFullYear) {
    overallSales = live2026.reduce((s, r) => s + r.revenue, 0);
    b2bSales = live2026
      .filter((r) => r.division === 'Sales Dealer (B2B)' || (!r.division && !/online|offline|shopee|tiktok|workshop/i.test(`${r.channel} ${r.category}`)))
      .reduce((s, r) => s + r.revenue, 0);
    b2cOnlineSales = live2026
      .filter((r) => r.division === 'Sales Online (B2C)')
      .reduce((s, r) => s + r.revenue, 0);
    b2cOfflineSales = live2026
      .filter((r) => r.division === 'Sales Offline (B2C)')
      .reduce((s, r) => s + r.revenue, 0);
    sourceNote = `Data 1 Live Full-Year 2026 (${live2026Months.size} months)`;
  }

  const divSum = b2bSales + b2cOnlineSales + b2cOfflineSales;
  const shareDenominator = overallSales > 0 ? overallSales : divSum || 1;
  const b2bSharePct = (b2bSales / shareDenominator) * 100;
  const b2cOnlineSharePct = (b2cOnlineSales / shareDenominator) * 100;
  const b2cOfflineSharePct = (b2cOfflineSales / shareDenominator) * 100;

  const annualTarget = report.annualTarget.target || 25_500_000;
  const targetAttainmentPct = annualTarget > 0 ? (overallSales / annualTarget) * 100 : 0;
  const targetRemaining = Math.max(annualTarget - overallSales, 0);
  const completedMonths = report.monthly2026.filter((m) => m.amount > 0).length || 12;
  const monthlyRunRate = overallSales / completedMonths;

  const yoyGrowthPct =
    report.monthly2025Total > 0
      ? ((overallSales - report.monthly2025Total) / report.monthly2025Total) * 100
      : null;

  const divisionMonthly2026 = report.staffTrends.months.map((shortMonth, idx) => {
    const b2b = report.staffTrends.b2bTotal.months[idx] ?? 0;
    const b2cOnline = report.staffTrends.b2cOnlineTotal.months[idx] ?? 0;
    const b2cOffline = report.staffTrends.b2cOfflineTotal.months[idx] ?? 0;
    const overallMonth = report.monthly2026[idx]?.amount ?? b2b + b2cOnline + b2cOffline;
    return {
      shortMonth,
      b2b,
      b2cOnline,
      b2cOffline,
      total: overallMonth,
    };
  });

  const totalDealers = report.activeDealerTotal.dealers;
  const activeDealers = report.activeDealerTotal.activeDealers;
  const inactiveDealers = Math.max(totalDealers - activeDealers, 0);

  const sortedPlatforms = [...report.onlinePlatforms].sort((a, b) => b.amount - a.amount);
  const topPlatform = sortedPlatforms[0];
  const totalOnlinePeriod = report.divisions.b2cOnline.amount || 1;
  const topPlatformSharePct = topPlatform ? (topPlatform.amount / totalOnlinePeriod) * 100 : 0;

  const sortedB2B = [...report.b2bGrowth.accounts].sort((a, b) => b.currentSales - a.currentSales);
  const top5B2BSum = sortedB2B.slice(0, 5).reduce((s, a) => s + a.currentSales, 0);
  const totalB2BPeriod = report.divisions.b2b.amount || 1;
  const top5B2BSharePct = (top5B2BSum / totalB2BPeriod) * 100;

  return {
    overallSales,
    b2bSales,
    b2cOnlineSales,
    b2cOfflineSales,
    b2bSharePct,
    b2cOnlineSharePct,
    b2cOfflineSharePct,
    annualTarget,
    targetAttainmentPct,
    targetRemaining,
    monthlyRunRate,
    yoyGrowthPct,
    sourceNote,
    divisionMonthly2026,
    dealerActivation: {
      totalDealers,
      activeDealers,
      inactiveDealers,
      activeRatePct: report.activeDealerTotal.activeRatePct,
      balanceTarget: report.activeDealerTotal.balanceTarget,
      targetPerDay: report.activeDealerTotal.targetPerDay,
      remainingDays: report.activeDealerTotal.remainingDays,
    },
    concentrationInsights: {
      topPlatformName: topPlatform?.name ?? 'TikTok',
      topPlatformSharePct,
      top5B2BSharePct,
      activeB2BAccountsCount: report.b2bGrowth.accounts.filter((a) => a.currentSales > 0).length,
      totalB2BAccountsCount: report.b2bGrowth.accounts.length,
    },
  };
}

export function computeManagementTargetOverview(
  report: MasterSalesReport,
  records: SaleRecord[] = [],
  dailyHQEntries: DailyHQEntry[] = [],
  selectedMonthLabel?: string,
  hasLiveData1 = false
): ManagementTargetOverview {
  const annualBreakdown = computeAnnual2026Breakdown(report, records, hasLiveData1);
  const targetRM = annualBreakdown.annualTarget;
  const achievedRM = annualBreakdown.overallSales;
  const outstandingRM = Math.max(targetRM - achievedRM, 0);
  const achievePct = targetRM > 0 ? (achievedRM / targetRM) * 100 : 0;
  const outstandingPct = targetRM > 0 ? (outstandingRM / targetRM) * 100 : 0;

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const monthlyBenchmarkTargetRM = targetRM > 0 ? targetRM / 12 : 0;

  const monthly: ManagementMonthlyTargetRow[] = report.monthly2026.map((m26, idx) => {
    const m25 = report.monthly2025[idx];
    const fullMonthName = monthNames[idx] ?? m26.shortMonth;
    const monthLabel = `${fullMonthName} 2026`;
    const staffBlock = report.monthlyTargets.find((b) =>
      b.monthLabel.toLowerCase().startsWith(fullMonthName.toLowerCase())
    );

    const companyActualRM = m26.amount ?? 0;
    const companyAttainPct =
      monthlyBenchmarkTargetRM > 0 ? (companyActualRM / monthlyBenchmarkTargetRM) * 100 : 0;
    const companyOutstandingRM = Math.max(monthlyBenchmarkTargetRM - companyActualRM, 0);
    const priorYearRM = m25?.amount ?? 0;
    const yoyPct =
      priorYearRM > 0 ? ((companyActualRM - priorYearRM) / priorYearRM) * 100 : null;

    const staffTargetRM = staffBlock?.totalTarget ?? 0;
    const staffAchievementRM = staffBlock?.totalAchievement ?? 0;
    const staffAchievePct = staffBlock?.totalAchievePct ?? 0;
    const staffOutstandingRM = Math.max(staffTargetRM - staffAchievementRM, 0);

    return {
      monthIdx: idx,
      shortMonth: m26.shortMonth,
      monthLabel,
      companyActualRM,
      monthlyBenchmarkTargetRM,
      companyAttainPct,
      companyOutstandingRM,
      priorYearRM,
      yoyPct,
      staffTargetRM,
      staffAchievementRM,
      staffAchievePct,
      staffOutstandingRM,
    };
  });

  // Resolve target month for Daily Management tracker
  const activeMonthIdx = (() => {
    if (selectedMonthLabel && selectedMonthLabel !== 'FULL_YEAR') {
      const idx = monthly.findIndex(
        (m) =>
          m.monthLabel.toLowerCase() === selectedMonthLabel.toLowerCase() ||
          selectedMonthLabel.toLowerCase().startsWith(m.shortMonth.toLowerCase())
      );
      if (idx >= 0) return idx;
    }
    const lastNonZero = [...monthly].reverse().find((m) => m.companyActualRM > 0);
    return lastNonZero ? lastNonZero.monthIdx : 11;
  })();

  const activeMonthRow = monthly[activeMonthIdx] ?? monthly[monthly.length - 1];
  const monthTargetRM =
    activeMonthRow?.monthlyBenchmarkTargetRM > 0
      ? activeMonthRow.monthlyBenchmarkTargetRM
      : activeMonthRow?.staffTargetRM ?? 0;
  const monthActualRM = activeMonthRow?.companyActualRM ?? 0;
  const monthRemainingRM = Math.max(monthTargetRM - monthActualRM, 0);
  const monthAttainPct = monthTargetRM > 0 ? (monthActualRM / monthTargetRM) * 100 : 0;

  const remainingWorkingDays =
    report.activeDealerTotal.remainingDays > 0 ? report.activeDealerTotal.remainingDays : 13;
  const totalWorkingDaysInMonth = 26;
  const elapsedWorkingDays = Math.max(totalWorkingDaysInMonth - remainingWorkingDays, 1);

  const dailyRequiredPaceRM =
    monthRemainingRM > 0 ? monthRemainingRM / remainingWorkingDays : 0;
  const avgDailyActualRM = monthActualRM / elapsedWorkingDays;

  // Build Daily rows from live Data 1 (preferred) or Data Daily Sales Report HQ
  const targetMonthPrefix = `2026-${String(activeMonthIdx + 1).padStart(2, '0')}`;
  const dailyMap = new Map<string, ManagementDailySalesRow>();

  const validLiveRecords = hasLiveData1
    ? records.filter(
        (r) =>
          !r.isNonSales &&
          r.status !== 'Cancelled' &&
          r.status !== 'Refunded' &&
          r.date.startsWith(targetMonthPrefix)
      )
    : [];

  if (validLiveRecords.length > 0) {
    for (const r of validLiveRecords) {
      const existing = dailyMap.get(r.date);
      if (existing) {
        existing.amount += r.revenue;
        existing.orders += 1;
      } else {
        dailyMap.set(r.date, {
          date: r.date,
          amount: r.revenue,
          orders: 1,
          source: 'Data 1',
        });
      }
    }
  } else if (dailyHQEntries.length > 0) {
    const hqForMonth = dailyHQEntries.filter((e) => e.date.startsWith(targetMonthPrefix));
    const hqPool = hqForMonth.length > 0 ? hqForMonth : dailyHQEntries;
    for (const entry of hqPool) {
      const existing = dailyMap.get(entry.date);
      if (existing) {
        existing.amount += entry.salesAmount;
        existing.orders += 1;
      } else {
        dailyMap.set(entry.date, {
          date: entry.date,
          amount: entry.salesAmount,
          orders: 1,
          source: 'HQ Daily',
        });
      }
    }
  }

  const dailyRows = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  return {
    yearly: {
      targetRM,
      achievedRM,
      achievePct,
      outstandingRM,
      outstandingPct,
      priorYearRM: report.monthly2025Total,
      yoyPct: annualBreakdown.yoyGrowthPct,
      divisions: [
        {
          label: 'Sales Dealer (B2B)',
          amount: annualBreakdown.b2bSales,
          sharePct: annualBreakdown.b2bSharePct,
        },
        {
          label: 'Sales Online (B2C)',
          amount: annualBreakdown.b2cOnlineSales,
          sharePct: annualBreakdown.b2cOnlineSharePct,
        },
        {
          label: 'Sales Offline (B2C)',
          amount: annualBreakdown.b2cOfflineSales,
          sharePct: annualBreakdown.b2cOfflineSharePct,
        },
      ],
    },
    monthly,
    daily: {
      monthLabel: activeMonthRow?.monthLabel ?? 'December 2026',
      monthTargetRM,
      monthActualRM,
      monthRemainingRM,
      monthAttainPct,
      remainingWorkingDays,
      dailyRequiredPaceRM,
      dealerDailyTargetRM: report.activeDealerTotal.targetPerDay,
      avgDailyActualRM,
      elapsedWorkingDays,
      dailyRows,
    },
  };
}

export function resolveStaffTabAccess(
  isAdminUser: boolean,
  isSignedIn: boolean,
  config: StaffPermissionConfig,
  userMapping?: StaffGmailMapping
): {
  allowedTabs: DashboardTab[];
  lockSalesTargetToOwnName: boolean;
  canViewCompanyTargets: boolean;
  canAccessSettings: boolean;
} {
  // Owner / Head of Sales OR unauthenticated Executive Preview Mode
  if (isAdminUser || !isSignedIn) {
    return {
      allowedTabs: [...ALL_NON_ADMIN_TABS, 'settings'],
      lockSalesTargetToOwnName: false,
      canViewCompanyTargets: true,
      canAccessSettings: true,
    };
  }

  // Signed-in non-admin staff member
  const customTabs = userMapping?.allowedTabs;
  let allowedTabs: DashboardTab[];

  if (customTabs && customTabs.length > 0) {
    allowedTabs = customTabs.filter((t): t is DashboardTab => ALL_NON_ADMIN_TABS.includes(t));
  } else if (!config.restrictStaffToPersonalView) {
    allowedTabs = [...ALL_NON_ADMIN_TABS];
  } else {
    allowedTabs = config.allowedStaffTabs.filter((t): t is DashboardTab =>
      ALL_NON_ADMIN_TABS.includes(t)
    );
  }

  if (allowedTabs.length === 0) {
    allowedTabs = ['sales-target'];
  }

  return {
    allowedTabs,
    lockSalesTargetToOwnName: config.lockSalesTargetToLoggedInStaff,
    canViewCompanyTargets: config.allowStaffViewCompanyTargets,
    canAccessSettings: false,
  };
}


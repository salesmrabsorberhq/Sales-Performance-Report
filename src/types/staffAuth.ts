import type { DashboardTab } from './sales';

export type UserAppRole = 'head_of_sales' | 'staff';

export interface StaffGmailMapping {
  email: string; // normalized lowercase gmail
  staffName: string;
  role: UserAppRole;
  allowedTabs?: DashboardTab[]; // Optional Owner per-staff tab override
  updatedAt: string;
}

export interface StaffPermissionConfig {
  restrictStaffToPersonalView: boolean;
  allowedStaffTabs: DashboardTab[];
  lockSalesTargetToLoggedInStaff: boolean;
  allowStaffViewCompanyTargets: boolean;
  recommendedWidgetIds: string[];
}

export interface StaffMonthlyTargetPoint {
  shortMonth: string;
  monthLabel: string;
  sales: number;
  target: number;
  achievePct: number | null;
}

export interface StaffAssignedAccount {
  name: string;
  segment: 'Branch' | 'Franchise' | 'Dealer HQ' | 'Dealer';
  currentSales: number;
  lastMonthSales: number;
  momPct: number | null;
  avgOrder: number;
}

export interface StaffPersonalSummary {
  staffName: string;
  periodLabel: string;
  divisionsActive: string[];
  targetRM: number;
  achievementRM: number;
  achievePct: number;
  outstandingRM: number;
  outstandingPct: number;
  ytdSalesRM: number;
  ytdB2BSales: number;
  ytdOnlineSales: number;
  ytdOfflineSales: number;
  dailyRunRateNeeded: number;
  remainingWorkingDays: number;
  teamRank: number | null;
  teamTotalRanked: number;
  monthlySeries: StaffMonthlyTargetPoint[];
  activeAccounts: StaffAssignedAccount[];
  dormantAccounts: StaffAssignedAccount[];
  retailConversion: {
    salesRM: number;
    totalLeads: number;
    totalConversion: number;
    crPct: number;
    aovRM: number;
  } | null;
  appointmentVisitsCount: number;
}

export interface ManagementMonthlyTargetRow {
  monthIdx: number;
  shortMonth: string;
  monthLabel: string;
  companyActualRM: number;
  monthlyBenchmarkTargetRM: number;
  companyAttainPct: number;
  companyOutstandingRM: number;
  priorYearRM: number;
  yoyPct: number | null;
  staffTargetRM: number;
  staffAchievementRM: number;
  staffAchievePct: number;
  staffOutstandingRM: number;
}

export interface ManagementDailySalesRow {
  date: string; // YYYY-MM-DD
  amount: number;
  orders: number;
  source: 'Data 1' | 'HQ Daily';
}

export interface ManagementTargetOverview {
  yearly: {
    targetRM: number;
    achievedRM: number;
    achievePct: number;
    outstandingRM: number;
    outstandingPct: number;
    priorYearRM: number;
    yoyPct: number | null;
    divisions: {
      label: string;
      amount: number;
      sharePct: number;
    }[];
  };
  monthly: ManagementMonthlyTargetRow[];
  daily: {
    monthLabel: string;
    monthTargetRM: number;
    monthActualRM: number;
    monthRemainingRM: number;
    monthAttainPct: number;
    remainingWorkingDays: number;
    dailyRequiredPaceRM: number;
    dealerDailyTargetRM: number;
    avgDailyActualRM: number;
    elapsedWorkingDays: number;
    dailyRows: ManagementDailySalesRow[];
  };
}

export interface Annual2026DivisionMonthly {
  shortMonth: string;
  b2b: number;
  b2cOnline: number;
  b2cOffline: number;
  total: number;
}

export interface Annual2026Summary {
  overallSales: number;
  b2bSales: number;
  b2cOnlineSales: number;
  b2cOfflineSales: number;
  b2bSharePct: number;
  b2cOnlineSharePct: number;
  b2cOfflineSharePct: number;
  annualTarget: number;
  targetAttainmentPct: number;
  targetRemaining: number;
  monthlyRunRate: number;
  yoyGrowthPct: number | null;
  sourceNote: string;
  divisionMonthly2026: Annual2026DivisionMonthly[];
  dealerActivation: {
    totalDealers: number;
    activeDealers: number;
    inactiveDealers: number;
    activeRatePct: number;
    balanceTarget: number;
    targetPerDay: number;
    remainingDays: number;
  };
  concentrationInsights: {
    topPlatformName: string;
    topPlatformSharePct: number;
    top5B2BSharePct: number;
    activeB2BAccountsCount: number;
    totalB2BAccountsCount: number;
  };
}

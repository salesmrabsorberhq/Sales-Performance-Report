export interface MonthlyAmountRow {
  month: string;
  shortMonth: string;
  amount: number;
  sharePct: number;
}

export interface BreakdownItem {
  name: string;
  amount: number;
  sharePct: number | null;
}

export interface GrowthComparisonRow {
  name: string;
  currentSales: number;
  lastMonthSales: number;
  momPct: number | null;
  lastYearSameMonthSales: number;
  yoyPct: number | null;
  contributionPct?: number | null;
}

export interface B2BAccountRow extends GrowthComparisonRow {
  segment: 'Branch' | 'Franchise' | 'Dealer HQ' | 'Dealer';
  tier: number | null;
  saName: string;
  isOfficial: boolean;
  saNew: string;
  avgOrder: number;
}

export interface StaffMonthlyTrendRow {
  staffName: string;
  months: number[]; // Jan..Dec (12 entries)
  totalSales: number;
  averageSales: number;
}

export interface StaffTargetRow {
  staffName: string;
  target: number;
  achievement: number;
  achievePct: number;
  outstandingRM: number;
  outstandingPct: number;
}

export interface MonthlyTargetBlock {
  monthLabel: string;
  rows: StaffTargetRow[];
  totalTarget: number;
  totalAchievement: number;
  totalAchievePct: number;
}

export interface ActiveDealerTeamRow {
  team: string;
  dealers: number;
  activeDealers: number;
  activeRatePct: number;
  contributionPct: number;
  balanceTarget: number;
  remainingMonths: number;
  targetPerMonth: number;
  remainingDays: number;
  targetPerDay: number;
}

export interface AnnualTargetOverview {
  target: number;
  currentSales: number;
  outstanding: number;
  contributionPct: number;
  salesTargetDealer: number;
}

export interface MonthlySeriesRow {
  name: string;
  months: number[]; // Jan..Dec (12 entries)
  total: number;
  average: number;
}

export interface MarketplacePeriodSummaryRow {
  platform: string;
  salesRM: number;
  adSpend: number;
  crPct: number;
  totalOrders: number;
  cpa: number;
  roas: number;
  totalCompleted: number;
  totalCanceled: number;
  canceledPct: number;
  avTotalSalesYear: number;
  avSalesPerOrder: number;
}

export interface RetailRepConversionRow {
  salesRep: string;
  salesRM: number;
  adSpend: number;
  crPct: number;
  totalLeads: number;
  cpa: number;
  roas: number;
  totalConversion: number;
  totalNonConversion: number;
  nonConversionPct: number;
  asvRM: number;
  aovRM: number;
  aqvQty: number;
}

export interface NamedCountRow {
  name: string;
  value: number;
}

export interface MasterSalesReport {
  sourceName: string;
  reportTitle: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalSales: number;

  divisions: {
    b2b: { label: string; amount: number; sharePct: number };
    b2cOnline: { label: string; amount: number; sharePct: number };
    b2cOffline: { label: string; amount: number; sharePct: number };
  };

  monthly2025: MonthlyAmountRow[];
  monthly2025Total: number;
  monthly2026: MonthlyAmountRow[];
  monthly2026Total: number;

  b2bCategories: BreakdownItem[];
  b2bBranchesList: BreakdownItem[];
  b2bFranchiseList: BreakdownItem[];
  b2bStaffBreakdown: BreakdownItem[];

  onlinePlatforms: BreakdownItem[];
  onlineOtherCosts: BreakdownItem[];
  onlineStaffBreakdown: BreakdownItem[];

  offlineRetailAmount: number;
  offlineStaffBreakdown: BreakdownItem[];

  overallGrowth: {
    summary: GrowthComparisonRow[];
    total: GrowthComparisonRow;
    branches: GrowthComparisonRow[];
    franchise: GrowthComparisonRow[];
    ecommerce: GrowthComparisonRow[];
    offlineRetail: GrowthComparisonRow[];
    repB2B: GrowthComparisonRow[];
    repB2COnline: GrowthComparisonRow[];
    repB2COffline: GrowthComparisonRow[];
  };

  b2bGrowth: {
    summary: GrowthComparisonRow[];
    total: GrowthComparisonRow;
    accounts: B2BAccountRow[];
  };

  staffTrends: {
    months: string[];
    b2b: StaffMonthlyTrendRow[];
    b2bTotal: StaffMonthlyTrendRow;
    b2cOnline: StaffMonthlyTrendRow[];
    b2cOnlineTotal: StaffMonthlyTrendRow;
    b2cOffline: StaffMonthlyTrendRow[];
    b2cOfflineTotal: StaffMonthlyTrendRow;
  };

  annualTarget: AnnualTargetOverview;
  activeDealerTeams: ActiveDealerTeamRow[];
  activeDealerTotal: ActiveDealerTeamRow;
  monthlyTargets: MonthlyTargetBlock[];

  marketplace: {
    monthlySales: MonthlySeriesRow[];
    monthlyOrders: MonthlySeriesRow[];
    monthlyCR: MonthlySeriesRow[];
    periodSummary: MarketplacePeriodSummaryRow[];
  };

  retailOffline: {
    monthlySales: MonthlySeriesRow[];
    monthlyQty: MonthlySeriesRow[];
    repConversion: RetailRepConversionRow[];
  };

  workshopAndLeads: {
    totalCustomerVisit: number;
    appointmentCount: number;
    walkInCount: number;
    totalHours: string;
    avgInstallTime: string;
    labourCost: number;
    avgSpendHQ: number;
    totalVehicleQty: number;
    serviceTypes: NamedCountRow[];
    workshopBays: NamedCountRow[];
    labourByBay: NamedCountRow[];
    staffAppointment: NamedCountRow[];
    staffWorkshop: NamedCountRow[];
    carBrands: NamedCountRow[];
    productPurchases: NamedCountRow[];
    paymentTypes: NamedCountRow[];
    carModels: NamedCountRow[];
    leadTotals: {
      totalProspect: number;
      totalLeads: number;
      totalCustomer: number;
      tiktok: number;
      meta: number;
      youtube: number;
      google: number;
      billboard: number;
      event: number;
      referral: number;
    };
    leadPlatforms: NamedCountRow[];
    leadStates: NamedCountRow[];
    leadTypes: NamedCountRow[];
  };
}

export interface DailyHQEntry {
  id: string;
  date: string; // YYYY-MM-DD
  customerName?: string;
  visitType: 'Appointment' | 'Walk-In' | 'Other';
  leadType: string;
  leadPlatform: string;
  state: string;
  serviceType: string;
  workshopBay: string;
  staffAppointment: string;
  staffWorkshop: string;
  carBrand: string;
  carModel: string;
  productPurchase: string;
  paymentType: string;
  vehicleQty: number;
  durationMinutes: number;
  labourCost: number;
  salesAmount: number;
}

export type OrderStatus = 'Completed' | 'Pending' | 'Cancelled' | 'Refunded';

export type Language = 'en' | 'bm';

export type DashboardTab =
  | 'overview'
  | 'sales-target'
  | 'b2b'
  | 'b2c'
  | 'workshop'
  | 'products'
  | 'transactions'
  | 'sheet'
  | 'settings';

export type NonSalesCategory = 'Claim & Warranty' | 'Marketing' | 'PRS' | 'Other Non-Sales';

export type SalesDivision = 'Sales Dealer (B2B)' | 'Sales Online (B2C)' | 'Sales Offline (B2C)';

export interface SaleRecord {
  id: string;
  date: string; // YYYY-MM-DD
  branch: string;
  salesperson: string;
  channel: string;
  category: string;
  product: string;
  vehicleModel?: string;
  customer?: string;
  qty: number;
  unitPrice: number;
  revenue: number;
  cost: number | null;
  status: OrderStatus;
  isNonSales?: boolean;
  nonSalesCategory?: NonSalesCategory;
  division?: SalesDivision;
}

export type CanonicalField =
  | 'id'
  | 'date'
  | 'branch'
  | 'salesperson'
  | 'channel'
  | 'category'
  | 'product'
  | 'vehicleModel'
  | 'customer'
  | 'qty'
  | 'unitPrice'
  | 'revenue'
  | 'cost'
  | 'status';

export type ColumnMapping = Partial<Record<CanonicalField, number | null>>;

export interface ParsedSheetGrid {
  headers: string[];
  rows: string[][];
  sourceName: string;
  sheetNames?: string[];
}

export interface TargetConfig {
  monthlyTarget: number;
  branchTargets: Record<string, number>;
  salespersonTargets: Record<string, number>;
}

export interface DatasetMeta {
  sourceName: string;
  importedAt: string;
  isSample: boolean;
  rowCount: number;
  hasCostData: boolean;
  currency: string;
}

export interface DashboardFilters {
  datePreset: 'all' | 'this_month' | 'last_month' | 'last_30' | 'last_90' | 'custom';
  startDate: string;
  endDate: string;
  branch: string;
  channel: string;
  category: string;
  salesperson: string;
  status: 'all' | OrderStatus;
  search: string;
}

export interface KpiSummary {
  totalRevenue: number;
  pendingRevenue: number;
  cancelledRevenue: number;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  totalUnits: number;
  avgOrderValue: number;
  totalCost: number;
  grossProfit: number;
  profitMarginPct: number | null;
  hasCostData: boolean;
  activeTarget: number;
  targetAttainmentPct: number;
  previousRevenue: number | null;
  revenueDeltaPct: number | null;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  revenue: number;
  profit: number;
  target: number;
  orders: number;
  units: number;
}

export interface GroupBreakdown {
  name: string;
  revenue: number;
  profit: number;
  cost: number;
  marginPct: number | null;
  orders: number;
  units: number;
  avgOrderValue: number;
  sharePct: number;
  target: number;
  attainmentPct: number | null;
}

export interface ProductBreakdown {
  name: string;
  category: string;
  revenue: number;
  profit: number;
  marginPct: number | null;
  units: number;
  orders: number;
  avgPrice: number;
  sharePct: number;
}

export interface SalespersonBreakdown extends GroupBreakdown {
  primaryBranch: string;
  cancelRatePct: number;
}

export interface ExecutiveInsight {
  id: string;
  tone: 'positive' | 'warning' | 'neutral';
  titleEn: string;
  titleBm: string;
  detailEn: string;
  detailBm: string;
}

export interface NonSalesSummary {
  total: number;
  count: number;
  claimWarranty: number;
  marketing: number;
  prs: number;
  other: number;
}

export interface DivisionSalesSummary {
  b2b: number;
  b2cOnline: number;
  b2cOffline: number;
}

export interface SalesAnalyticsResult {
  kpis: KpiSummary;
  nonSales: NonSalesSummary;
  byDivision: DivisionSalesSummary;
  timeSeries: TimeSeriesPoint[];
  timeGranularity: 'day' | 'month' | 'year';
  byBranch: GroupBreakdown[];
  byChannel: GroupBreakdown[];
  byCategory: GroupBreakdown[];
  byProduct: ProductBreakdown[];
  bySalesperson: SalespersonBreakdown[];
  insights: ExecutiveInsight[];
}

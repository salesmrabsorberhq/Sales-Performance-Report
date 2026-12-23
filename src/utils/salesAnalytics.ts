import type {
  DashboardFilters,
  DivisionSalesSummary,
  ExecutiveInsight,
  GroupBreakdown,
  NonSalesSummary,
  ProductBreakdown,
  SaleRecord,
  SalesAnalyticsResult,
  SalespersonBreakdown,
  TargetConfig,
  TimeSeriesPoint,
} from '../types/sales';
import type { MasterSalesReport } from '../types/masterReport';
import { classifyNonSalesCategory, classifySalesDivision } from './multiTabSheetsParser';
import { normalizeSheetDate } from './sheetParser';

export type RevenueInclusionMode = 'completed_or_active' | 'all_active' | 'completed_only' | 'all_rows';

export interface DashboardTallyCheck {
  dashboardTabName: string;
  dashboardStartDate: string | null;
  dashboardEndDate: string | null;
  dashboardPeriodLabel: string;
  dashboardTotalSales: number;
  data1TotalSales: number;
  rawActiveData1Total: number;
  nonSalesSummary: NonSalesSummary;
  difference: number;
  isTallied: boolean;
  inclusionMode: RevenueInclusionMode;
  data1RowCountInPeriod: number;
}

export function isRecordNonSales(record: SaleRecord): boolean {
  if (record.isNonSales !== undefined) return record.isNonSales;
  return classifyNonSalesCategory({
    category: record.category,
    channel: record.channel,
    product: record.product,
  }) !== null;
}

export function summarizeNonSalesRecords(records: SaleRecord[]): NonSalesSummary {
  const summary: NonSalesSummary = {
    total: 0,
    count: 0,
    claimWarranty: 0,
    marketing: 0,
    prs: 0,
    other: 0,
  };

  for (const r of records) {
    if (r.status === 'Cancelled' || r.status === 'Refunded') continue;
    const cat =
      r.nonSalesCategory ??
      classifyNonSalesCategory({
        category: r.category,
        channel: r.channel,
        product: r.product,
      });
    if (!cat && !r.isNonSales) continue;
    summary.total += r.revenue;
    summary.count += 1;
    if (cat === 'Claim & Warranty') summary.claimWarranty += r.revenue;
    else if (cat === 'Marketing') summary.marketing += r.revenue;
    else if (cat === 'PRS') summary.prs += r.revenue;
    else summary.other += r.revenue;
  }

  return summary;
}

function isIncludedInRevenue(
  record: SaleRecord,
  mode: RevenueInclusionMode,
  hasAnyCompleted: boolean
): boolean {
  if (isRecordNonSales(record)) return false;
  if (mode === 'all_rows') return true;
  if (mode === 'all_active') return record.status !== 'Cancelled' && record.status !== 'Refunded';
  if (mode === 'completed_only') return record.status === 'Completed';
  return hasAnyCompleted
    ? record.status === 'Completed'
    : record.status !== 'Cancelled' && record.status !== 'Refunded';
}

function parseDashboardPeriodBounds(report: MasterSalesReport): { start: string | null; end: string | null } {
  const startNorm = normalizeSheetDate(report.startDate, '');
  const endNorm = normalizeSheetDate(report.endDate, '');
  if (startNorm && endNorm) {
    return { start: startNorm, end: endNorm };
  }
  const parts = report.periodLabel.split(/[–-]/).map((p) => normalizeSheetDate(p.trim(), ''));
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return { start: parts[0], end: parts[1] };
  }
  return { start: startNorm || null, end: endNorm || null };
}

export function reconcileData1WithDashboardSales(
  data1Records: SaleRecord[],
  masterReport: MasterSalesReport | null,
  dashboardTabName = 'Dashboard Sales'
): DashboardTallyCheck | null {
  if (!masterReport) return null;
  const { start, end } = parseDashboardPeriodBounds(masterReport);

  const inPeriod = data1Records.filter((r) => {
    if (start && r.date < start) return false;
    if (end && r.date > end) return false;
    return true;
  });

  const target = masterReport.totalSales;
  const candidateModes: RevenueInclusionMode[] = ['all_active', 'completed_only', 'all_rows'];
  let bestMode: RevenueInclusionMode = 'all_active';
  let bestSum = inPeriod
    .filter((r) => isIncludedInRevenue(r, 'all_active', true))
    .reduce((s, r) => s + r.revenue, 0);
  let bestDiff = Math.abs(bestSum - target);

  for (const mode of candidateModes.slice(1)) {
    const sum = inPeriod
      .filter((r) => isIncludedInRevenue(r, mode, true))
      .reduce((s, r) => s + r.revenue, 0);
    const diff = Math.abs(sum - target);
    if (diff < bestDiff - 0.005) {
      bestDiff = diff;
      bestSum = sum;
      bestMode = mode;
    }
  }

  const nonSalesSummary = summarizeNonSalesRecords(inPeriod);
  const rawActiveData1Total = inPeriod
    .filter((r) => r.status !== 'Cancelled' && r.status !== 'Refunded')
    .reduce((s, r) => s + r.revenue, 0);

  const difference = bestSum - target;
  return {
    dashboardTabName,
    dashboardStartDate: start,
    dashboardEndDate: end,
    dashboardPeriodLabel: masterReport.periodLabel,
    dashboardTotalSales: target,
    data1TotalSales: bestSum,
    rawActiveData1Total,
    nonSalesSummary,
    difference,
    isTallied: Math.abs(difference) < 1,
    inclusionMode: bestMode,
    data1RowCountInPeriod: inPeriod.length,
  };
}

export function getReferenceLatestDate(records: SaleRecord[]): string {
  if (records.length === 0) return '2026-12-17';
  let maxDate = records[0].date;
  for (const r of records) {
    if (r.date > maxDate) maxDate = r.date;
  }
  return maxDate;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function resolveDateBounds(
  records: SaleRecord[],
  filters: Pick<DashboardFilters, 'datePreset' | 'startDate' | 'endDate'>
): { start: string | null; end: string | null } {
  if (filters.datePreset === 'all') {
    return { start: null, end: null };
  }
  if (filters.datePreset === 'custom') {
    return {
      start: filters.startDate || null,
      end: filters.endDate || null,
    };
  }

  const latest = getReferenceLatestDate(records);
  const [yr, mo] = latest.split('-').map(Number);

  if (filters.datePreset === 'this_month') {
    const start = `${yr}-${String(mo).padStart(2, '0')}-01`;
    return { start, end: latest };
  }

  if (filters.datePreset === 'last_month') {
    const prevDate = new Date(Date.UTC(yr, mo - 2, 1));
    const pYr = prevDate.getUTCFullYear();
    const pMo = prevDate.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(pYr, pMo, 0)).getUTCDate();
    return {
      start: `${pYr}-${String(pMo).padStart(2, '0')}-01`,
      end: `${pYr}-${String(pMo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  if (filters.datePreset === 'last_30') {
    return { start: addDaysIso(latest, -29), end: latest };
  }

  if (filters.datePreset === 'last_90') {
    return { start: addDaysIso(latest, -89), end: latest };
  }

  return { start: null, end: null };
}

export function filterSaleRecords(
  records: SaleRecord[],
  filters: DashboardFilters,
  ignoreDate = false
): SaleRecord[] {
  const { start, end } = ignoreDate
    ? { start: null, end: null }
    : resolveDateBounds(records, filters);
  const query = filters.search.trim().toLowerCase();

  return records.filter((r) => {
    if (start && r.date < start) return false;
    if (end && r.date > end) return false;
    if (filters.branch !== 'all' && r.branch !== filters.branch) return false;
    if (filters.channel !== 'all' && r.channel !== filters.channel) return false;
    if (filters.category !== 'all' && r.category !== filters.category) return false;
    if (filters.salesperson !== 'all' && r.salesperson !== filters.salesperson) return false;
    if (filters.status !== 'all' && r.status !== filters.status) return false;
    if (query) {
      const haystack = `${r.id} ${r.product} ${r.vehicleModel ?? ''} ${r.customer ?? ''} ${r.salesperson} ${r.branch} ${r.channel}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[(m || 1) - 1]} ${String(y).slice(2)}`;
}

function formatDayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[(m || 1) - 1]}`;
}

export function computeSalesAnalytics(
  allRecords: SaleRecord[],
  filters: DashboardFilters,
  targets: TargetConfig,
  granularityOverride: 'auto' | 'day' | 'month' | 'year' = 'auto',
  inclusionMode: RevenueInclusionMode = 'completed_or_active'
): SalesAnalyticsResult {
  const filtered = filterSaleRecords(allRecords, filters);
  const nonSales = summarizeNonSalesRecords(filtered);
  const salesFiltered = filtered.filter((r) => !isRecordNonSales(r));
  const completedList = salesFiltered.filter((r) => r.status === 'Completed');
  const pendingList = salesFiltered.filter((r) => r.status === 'Pending');
  const cancelledList = salesFiltered.filter((r) => r.status === 'Cancelled' || r.status === 'Refunded');
  const hasAnyCompleted = completedList.length > 0;

  const revenueRecords = salesFiltered.filter((r) => isIncludedInRevenue(r, inclusionMode, hasAnyCompleted));

  const byDivision: DivisionSalesSummary = { b2b: 0, b2cOnline: 0, b2cOffline: 0 };
  for (const r of revenueRecords) {
    const div = r.division ?? classifySalesDivision({ channel: r.channel, category: r.category, branch: r.branch });
    if (div === 'Sales Online (B2C)') byDivision.b2cOnline += r.revenue;
    else if (div === 'Sales Offline (B2C)') byDivision.b2cOffline += r.revenue;
    else byDivision.b2b += r.revenue;
  }

  const totalRevenue = revenueRecords.reduce((s, r) => s + r.revenue, 0);
  const pendingRevenue = pendingList.reduce((s, r) => s + r.revenue, 0);
  const cancelledRevenue = cancelledList.reduce((s, r) => s + r.revenue, 0);
  const totalUnits = revenueRecords.reduce((s, r) => s + r.qty, 0);
  const completedOrders = completedList.length;
  const totalOrders = salesFiltered.length;
  const cancelledOrders = cancelledList.length;
  const avgOrderValue = revenueRecords.length > 0 ? totalRevenue / revenueRecords.length : 0;

  const recordsWithCost = revenueRecords.filter((r) => r.cost !== null);
  const hasCostData = recordsWithCost.length > 0;
  const totalCost = recordsWithCost.reduce((s, r) => s + (r.cost ?? 0), 0);
  const revenueWithCost = recordsWithCost.reduce((s, r) => s + r.revenue, 0);
  const grossProfit = hasCostData ? revenueWithCost - totalCost : 0;
  const profitMarginPct = hasCostData && revenueWithCost > 0 ? (grossProfit / revenueWithCost) * 100 : null;

  // Determine active target scaled to distinct months in filtered view (or branch/person filter)
  const distinctMonths = new Set(revenueRecords.map((r) => r.date.slice(0, 7)));
  const monthMultiplier = Math.max(distinctMonths.size, 1);

  let baseMonthlyTarget = targets.monthlyTarget;
  if (filters.branch !== 'all' && targets.branchTargets[filters.branch] !== undefined) {
    baseMonthlyTarget = targets.branchTargets[filters.branch];
  } else if (filters.salesperson !== 'all' && targets.salespersonTargets[filters.salesperson] !== undefined) {
    baseMonthlyTarget = targets.salespersonTargets[filters.salesperson];
  }

  const activeTarget = baseMonthlyTarget * monthMultiplier;
  const targetAttainmentPct = activeTarget > 0 ? (totalRevenue / activeTarget) * 100 : 0;

  // Period-over-period delta calculation
  let previousRevenue: number | null = null;
  let revenueDeltaPct: number | null = null;
  const { start, end } = resolveDateBounds(allRecords, filters);
  if (start && end) {
    const startMs = Date.parse(`${start}T00:00:00Z`);
    const endMs = Date.parse(`${end}T00:00:00Z`);
    const spanDays = Math.max(Math.round((endMs - startMs) / 86400000) + 1, 1);
    const prevEnd = addDaysIso(start, -1);
    const prevStart = addDaysIso(prevEnd, -(spanDays - 1));
    const nonDateFiltered = filterSaleRecords(allRecords, filters, true);
    const prevRecords = nonDateFiltered.filter(
      (r) =>
        r.date >= prevStart &&
        r.date <= prevEnd &&
        isIncludedInRevenue(r, inclusionMode, hasAnyCompleted)
    );
    if (prevRecords.length > 0) {
      previousRevenue = prevRecords.reduce((s, r) => s + r.revenue, 0);
      if (previousRevenue > 0) {
        revenueDeltaPct = ((totalRevenue - previousRevenue) / previousRevenue) * 100;
      }
    }
  }

  // Time series grouping: daily, monthly, or yearly
  const datesSorted = revenueRecords.map((r) => r.date).sort();
  let spanInDays = 0;
  if (datesSorted.length >= 2) {
    spanInDays = Math.round(
      (Date.parse(`${datesSorted[datesSorted.length - 1]}T00:00:00Z`) -
        Date.parse(`${datesSorted[0]}T00:00:00Z`)) /
        86400000
    );
  }
  const timeGranularity: 'day' | 'month' | 'year' =
    granularityOverride === 'auto'
      ? spanInDays <= 45
        ? 'day'
        : spanInDays > 730
        ? 'year'
        : 'month'
      : granularityOverride;
  const seriesMap = new Map<string, TimeSeriesPoint>();

  for (const r of revenueRecords) {
    const key =
      timeGranularity === 'day'
        ? r.date
        : timeGranularity === 'month'
        ? r.date.slice(0, 7)
        : r.date.slice(0, 4);
    const existing = seriesMap.get(key) ?? {
      key,
      label:
        timeGranularity === 'day'
          ? formatDayLabel(key)
          : timeGranularity === 'month'
          ? formatMonthLabel(key)
          : key,
      revenue: 0,
      profit: 0,
      target:
        timeGranularity === 'year'
          ? baseMonthlyTarget * 12
          : timeGranularity === 'month'
          ? baseMonthlyTarget
          : baseMonthlyTarget / 30,
      orders: 0,
      units: 0,
    };
    existing.revenue += r.revenue;
    existing.profit += r.cost !== null ? r.revenue - r.cost : 0;
    existing.orders += 1;
    existing.units += r.qty;
    seriesMap.set(key, existing);
  }

  const timeSeries = Array.from(seriesMap.values()).sort((a, b) => a.key.localeCompare(b.key));

  // Breakdown helper
  const buildBreakdown = (
    keyFn: (r: SaleRecord) => string,
    targetLookup?: Record<string, number>
  ): GroupBreakdown[] => {
    const map = new Map<string, { revenue: number; cost: number; revWithCost: number; orders: number; units: number }>();
    for (const r of revenueRecords) {
      const k = keyFn(r);
      const cur = map.get(k) ?? { revenue: 0, cost: 0, revWithCost: 0, orders: 0, units: 0 };
      cur.revenue += r.revenue;
      if (r.cost !== null) {
        cur.cost += r.cost;
        cur.revWithCost += r.revenue;
      }
      cur.orders += 1;
      cur.units += r.qty;
      map.set(k, cur);
    }

    return Array.from(map.entries())
      .map(([name, v]) => {
        const profit = v.revWithCost > 0 ? v.revWithCost - v.cost : 0;
        const marginPct = v.revWithCost > 0 ? (profit / v.revWithCost) * 100 : null;
        const rawTarget = targetLookup?.[name];
        const target = rawTarget !== undefined ? rawTarget * monthMultiplier : 0;
        const attainmentPct = target > 0 ? (v.revenue / target) * 100 : null;
        return {
          name,
          revenue: v.revenue,
          profit,
          cost: v.cost,
          marginPct,
          orders: v.orders,
          units: v.units,
          avgOrderValue: v.orders > 0 ? v.revenue / v.orders : 0,
          sharePct: totalRevenue > 0 ? (v.revenue / totalRevenue) * 100 : 0,
          target,
          attainmentPct,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  };

  const byBranch = buildBreakdown((r) => r.branch, targets.branchTargets);
  const byChannel = buildBreakdown((r) => r.channel);
  const byCategory = buildBreakdown((r) => r.category);

  // Product breakdown
  const prodMap = new Map<
    string,
    { category: string; revenue: number; cost: number; revWithCost: number; units: number; orders: number }
  >();
  for (const r of revenueRecords) {
    const cur = prodMap.get(r.product) ?? {
      category: r.category,
      revenue: 0,
      cost: 0,
      revWithCost: 0,
      units: 0,
      orders: 0,
    };
    cur.revenue += r.revenue;
    if (r.cost !== null) {
      cur.cost += r.cost;
      cur.revWithCost += r.revenue;
    }
    cur.units += r.qty;
    cur.orders += 1;
    prodMap.set(r.product, cur);
  }
  const byProduct: ProductBreakdown[] = Array.from(prodMap.entries())
    .map(([name, v]) => {
      const profit = v.revWithCost > 0 ? v.revWithCost - v.cost : 0;
      const marginPct = v.revWithCost > 0 ? (profit / v.revWithCost) * 100 : null;
      return {
        name,
        category: v.category,
        revenue: v.revenue,
        profit,
        marginPct,
        units: v.units,
        orders: v.orders,
        avgPrice: v.units > 0 ? v.revenue / v.units : 0,
        sharePct: totalRevenue > 0 ? (v.revenue / totalRevenue) * 100 : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  // Salesperson breakdown (including cancellation rate across sales records for that rep)
  const repTotals = new Map<string, { total: number; cancelled: number; branchCounts: Map<string, number> }>();
  for (const r of salesFiltered) {
    const cur = repTotals.get(r.salesperson) ?? { total: 0, cancelled: 0, branchCounts: new Map() };
    cur.total += 1;
    if (r.status === 'Cancelled' || r.status === 'Refunded') cur.cancelled += 1;
    cur.branchCounts.set(r.branch, (cur.branchCounts.get(r.branch) ?? 0) + 1);
    repTotals.set(r.salesperson, cur);
  }

  const bySalesperson: SalespersonBreakdown[] = buildBreakdown(
    (r) => r.salesperson,
    targets.salespersonTargets
  ).map((g) => {
    const meta = repTotals.get(g.name);
    let primaryBranch = 'Main HQ';
    let maxBranchCount = -1;
    if (meta) {
      for (const [bName, count] of meta.branchCounts.entries()) {
        if (count > maxBranchCount) {
          maxBranchCount = count;
          primaryBranch = bName;
        }
      }
    }
    const cancelRatePct = meta && meta.total > 0 ? (meta.cancelled / meta.total) * 100 : 0;
    return {
      ...g,
      primaryBranch,
      cancelRatePct,
    };
  });

  // Deterministic executive insights
  const insights: ExecutiveInsight[] = [];
  if (byBranch.length > 0) {
    const topBranch = byBranch[0];
    insights.push({
      id: 'top-branch',
      tone: 'positive',
      titleEn: `Top Branch: ${topBranch.name}`,
      titleBm: `Cawangan Tertinggi: ${topBranch.name}`,
      detailEn: `Contributed ${topBranch.sharePct.toFixed(1)}% of total revenue (${topBranch.orders} orders, ${topBranch.units} units).`,
      detailBm: `Menyumbang ${topBranch.sharePct.toFixed(1)}% daripada jumlah jualan (${topBranch.orders} pesanan, ${topBranch.units} unit).`,
    });
  }

  if (byProduct.length > 0) {
    const topSku = byProduct[0];
    insights.push({
      id: 'top-product',
      tone: 'neutral',
      titleEn: `Best-Selling SKU: ${topSku.name}`,
      titleBm: `Produk Terlaris: ${topSku.name}`,
      detailEn: `${topSku.units} units sold generating ${topSku.sharePct.toFixed(1)}% of sales revenue.`,
      detailBm: `${topSku.units} unit terjual, menyumbang ${topSku.sharePct.toFixed(1)}% daripada hasil jualan.`,
    });
  }

  const cancelRateOverall = totalOrders > 0 ? (cancelledOrders / totalOrders) * 100 : 0;
  if (cancelRateOverall >= 8) {
    insights.push({
      id: 'cancel-alert',
      tone: 'warning',
      titleEn: `Cancellation Rate Elevated (${cancelRateOverall.toFixed(1)}%)`,
      titleBm: `Kadar Pembatalan Tinggi (${cancelRateOverall.toFixed(1)}%)`,
      detailEn: `${cancelledOrders} orders cancelled or refunded, representing RM ${cancelledRevenue.toFixed(0)} in lost value.`,
      detailBm: `${cancelledOrders} pesanan dibatalkan atau dipulangkan, bernilai RM ${cancelledRevenue.toFixed(0)}.`,
    });
  } else if (activeTarget > 0) {
    insights.push({
      id: 'target-pace',
      tone: targetAttainmentPct >= 100 ? 'positive' : targetAttainmentPct >= 75 ? 'neutral' : 'warning',
      titleEn: `Target Attainment at ${targetAttainmentPct.toFixed(1)}%`,
      titleBm: `Pencapaian Sasaran pada ${targetAttainmentPct.toFixed(1)}%`,
      detailEn:
        targetAttainmentPct >= 100
          ? `Sales exceeded the RM ${activeTarget.toLocaleString('en-MY')} target benchmark.`
          : `RM ${(activeTarget - totalRevenue).toLocaleString('en-MY', { maximumFractionDigits: 0 })} remaining to reach target.`,
      detailBm:
        targetAttainmentPct >= 100
          ? `Jualan melepasi sasaran RM ${activeTarget.toLocaleString('en-MY')}.`
          : `Baki RM ${(activeTarget - totalRevenue).toLocaleString('en-MY', { maximumFractionDigits: 0 })} untuk capai sasaran.`,
    });
  }

  return {
    kpis: {
      totalRevenue,
      pendingRevenue,
      cancelledRevenue,
      totalOrders,
      completedOrders,
      cancelledOrders,
      totalUnits,
      avgOrderValue,
      totalCost,
      grossProfit,
      profitMarginPct,
      hasCostData,
      activeTarget,
      targetAttainmentPct,
      previousRevenue,
      revenueDeltaPct,
    },
    nonSales,
    byDivision,
    timeSeries,
    timeGranularity,
    byBranch,
    byChannel,
    byCategory,
    byProduct,
    bySalesperson,
    insights,
  };
}

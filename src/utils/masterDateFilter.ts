import type { DashboardFilters } from '../types/sales';
import type { MasterSalesReport, StaffTargetRow } from '../types/masterReport';
import { normalizeSheetDate } from './sheetParser';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL = [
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

export interface MasterDateRangeSummary {
  isFiltered: boolean;
  isPartialMonthRange: boolean;
  selectedMonthIndices: number[];
  rangeLabel: string;
  total2026: number;
  total2025: number;
  yoyPct: number | null;
  marketplaceByPlatform: {
    platform: string;
    salesRM: number;
    orders: number;
    avgCrPct: number;
    avgMonthlySales: number;
  }[];
  retailMonthlyByRep: {
    name: string;
    salesRM: number;
    qty: number;
  }[];
  staffTargetPeriod: {
    label: string;
    rows: StaffTargetRow[];
    totalTarget: number;
    totalAchievement: number;
    totalAchievePct: number;
  };
}

function clampMonthIdx(m: number): number {
  return Math.max(0, Math.min(11, m));
}

function parseIsoParts(iso: string): { year: number; monthIdx: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIdx = clampMonthIdx(Number(match[2]) - 1);
  const day = Number(match[3]);
  return { year, monthIdx, day };
}

function lastDayOfMonth(year: number, monthIdx: number): number {
  return new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
}

export function resolveMasterDateRange(
  report: MasterSalesReport,
  datePreset: DashboardFilters['datePreset'],
  startDate: string,
  endDate: string
): MasterDateRangeSummary {
  const normalizedEndIso = normalizeSheetDate(report.endDate, '');
  const endParts = parseIsoParts(normalizedEndIso) ?? { year: 2026, monthIdx: 11, day: 31 };
  const refYear = endParts.year;
  const refMonth = endParts.monthIdx;

  let selectedMonthIndices: number[] = Array.from({ length: 12 }, (_, i) => i);
  let isFiltered = false;
  let isPartialMonthRange = false;

  if (datePreset === 'this_month') {
    selectedMonthIndices = [refMonth];
    isFiltered = true;
  } else if (datePreset === 'last_month') {
    selectedMonthIndices = [clampMonthIdx(refMonth - 1)];
    isFiltered = true;
  } else if (datePreset === 'last_30') {
    const startM = clampMonthIdx(refMonth - 1);
    selectedMonthIndices = startM === refMonth ? [refMonth] : [startM, refMonth];
    isFiltered = true;
    isPartialMonthRange = true;
  } else if (datePreset === 'last_90') {
    const startM = clampMonthIdx(refMonth - 2);
    selectedMonthIndices = [];
    for (let m = startM; m <= refMonth; m++) selectedMonthIndices.push(m);
    isFiltered = true;
  } else if (datePreset === 'custom' && (startDate || endDate)) {
    isFiltered = true;
    const s = startDate ? parseIsoParts(startDate) : null;
    const e = endDate ? parseIsoParts(endDate) : null;

    if (s && e && s.year === e.year && s.year !== refYear) {
      // Selected a non-2026 year; no 2026 months match directly
      selectedMonthIndices = [];
      isPartialMonthRange = true;
    } else {
      let fromMonth = 0;
      let toMonth = 11;

      if (s) {
        if (s.year < refYear) {
          fromMonth = 0;
        } else if (s.year > refYear) {
          fromMonth = 12;
        } else {
          fromMonth = s.monthIdx;
          if (s.day > 1) isPartialMonthRange = true;
        }
      }

      if (e) {
        if (e.year > refYear) {
          toMonth = 11;
        } else if (e.year < refYear) {
          toMonth = -1;
        } else {
          toMonth = e.monthIdx;
          if (e.day < lastDayOfMonth(e.year, e.monthIdx)) {
            isPartialMonthRange = true;
          }
        }
      }

      if (fromMonth > toMonth) {
        selectedMonthIndices = [];
      } else {
        selectedMonthIndices = [];
        for (let m = Math.max(0, fromMonth); m <= Math.min(11, toMonth); m++) {
          selectedMonthIndices.push(m);
        }
      }
    }
  }

  const total2026 = selectedMonthIndices.reduce(
    (sum, idx) => sum + (report.monthly2026[idx]?.amount ?? 0),
    0
  );
  const total2025 = selectedMonthIndices.reduce(
    (sum, idx) => sum + (report.monthly2025[idx]?.amount ?? 0),
    0
  );
  const yoyPct = total2025 > 0 ? ((total2026 - total2025) / total2025) * 100 : null;

  let rangeLabel = `${MONTH_SHORT[0]}–${MONTH_SHORT[11]} ${refYear}`;
  if (datePreset === 'custom' && (startDate || endDate)) {
    rangeLabel = `${startDate || '...'} – ${endDate || '...'}`;
  } else if (selectedMonthIndices.length === 1) {
    rangeLabel = `${MONTH_SHORT[selectedMonthIndices[0]]} ${refYear}`;
  } else if (selectedMonthIndices.length > 1 && selectedMonthIndices.length < 12) {
    rangeLabel = `${MONTH_SHORT[selectedMonthIndices[0]]}–${
      MONTH_SHORT[selectedMonthIndices[selectedMonthIndices.length - 1]]
    } ${refYear}`;
  } else if (selectedMonthIndices.length === 0) {
    rangeLabel = `${startDate || ''} – ${endDate || ''}`.trim() || 'No 2026 Months';
  }

  const monthCount = Math.max(selectedMonthIndices.length, 1);

  const marketplaceByPlatform = report.marketplace.monthlySales.map((salesRow) => {
    const orderRow = report.marketplace.monthlyOrders.find((o) => o.name === salesRow.name);
    const crRow = report.marketplace.monthlyCR.find((c) => c.name === salesRow.name);
    const salesRM = selectedMonthIndices.reduce((s, idx) => s + (salesRow.months[idx] ?? 0), 0);
    const orders = selectedMonthIndices.reduce((s, idx) => s + (orderRow?.months[idx] ?? 0), 0);
    const crVals = selectedMonthIndices
      .map((idx) => crRow?.months[idx] ?? 0)
      .filter((v) => v > 0);
    const avgCrPct = crVals.length > 0 ? crVals.reduce((a, b) => a + b, 0) / crVals.length : 0;
    return {
      platform: salesRow.name,
      salesRM,
      orders,
      avgCrPct,
      avgMonthlySales: selectedMonthIndices.length > 0 ? salesRM / monthCount : 0,
    };
  });

  const retailMonthlyByRep = report.retailOffline.monthlySales.map((salesRow) => {
    const qtyRow = report.retailOffline.monthlyQty.find((q) => q.name === salesRow.name);
    const salesRM = selectedMonthIndices.reduce((s, idx) => s + (salesRow.months[idx] ?? 0), 0);
    const qty = selectedMonthIndices.reduce((s, idx) => s + (qtyRow?.months[idx] ?? 0), 0);
    return {
      name: salesRow.name,
      salesRM,
      qty,
    };
  });

  const matchingTargetBlocks = report.monthlyTargets.filter((block) =>
    selectedMonthIndices.some((mIdx) =>
      block.monthLabel.toLowerCase().startsWith(MONTH_FULL[mIdx].toLowerCase())
    )
  );

  const targetMap = new Map<string, StaffTargetRow>();
  for (const block of matchingTargetBlocks) {
    for (const row of block.rows) {
      const existing = targetMap.get(row.staffName);
      if (existing) {
        existing.target += row.target;
        existing.achievement += row.achievement;
        existing.outstandingRM += row.outstandingRM;
      } else {
        targetMap.set(row.staffName, { ...row });
      }
    }
  }

  const targetRows = Array.from(targetMap.values())
    .map((r) => ({
      ...r,
      achievePct: r.target > 0 ? (r.achievement / r.target) * 100 : 0,
      outstandingPct: r.target > 0 ? (r.outstandingRM / r.target) * 100 : 100,
    }))
    .sort((a, b) => b.achievement - a.achievement);

  const totalTarget = targetRows.reduce((s, r) => s + r.target, 0);
  const totalAchievement = targetRows.reduce((s, r) => s + r.achievement, 0);

  return {
    isFiltered,
    isPartialMonthRange,
    selectedMonthIndices,
    rangeLabel,
    total2026,
    total2025,
    yoyPct,
    marketplaceByPlatform,
    retailMonthlyByRep,
    staffTargetPeriod: {
      label: rangeLabel,
      rows: targetRows,
      totalTarget,
      totalAchievement,
      totalAchievePct: totalTarget > 0 ? (totalAchievement / totalTarget) * 100 : 0,
    },
  };
}

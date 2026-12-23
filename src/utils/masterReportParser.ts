import type {
  ActiveDealerTeamRow,
  B2BAccountRow,
  BreakdownItem,
  GrowthComparisonRow,
  MarketplacePeriodSummaryRow,
  MasterSalesReport,
  MonthlyAmountRow,
  MonthlySeriesRow,
  MonthlyTargetBlock,
  NamedCountRow,
  RetailRepConversionRow,
  StaffMonthlyTrendRow,
  StaffTargetRow,
} from '../types/masterReport';

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_2026 = [
  'January 2026',
  'February 2026',
  'March 2026',
  'April 2026',
  'May 2026',
  'June 2026',
  'July 2026',
  'August 2026',
  'September 2026',
  'October 2026',
  'November 2026',
  'December 2026',
];

export function parseCsvGrid(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else if (ch !== '\r') {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

export function isMasterReportCsv(text: string): boolean {
  const sample = text.slice(0, 12000);
  return (
    sample.includes('SALES REPORT') &&
    (sample.includes('SALES GROWTH PERFORMANCE') || sample.includes('Sales By Month')) &&
    (sample.includes('Sales Dealer (B2B)') || sample.includes('Sales By Division'))
  );
}

function cell(grid: string[][], r: number, c: number): string {
  if (r < 0 || r >= grid.length) return '';
  const row = grid[r];
  if (!row || c < 0 || c >= row.length) return '';
  return row[c].trim();
}

function parseNum(raw: string): number {
  const clean = raw.trim();
  if (!clean || clean === '-' || clean === '#DIV/0!' || clean === '#N/A' || clean === '#VALUE!') {
    return 0;
  }
  const stripped = clean
    .replace(/[▲▼]/g, '')
    .replace(/RM/gi, '')
    .replace(/,/g, '')
    .replace(/%/g, '')
    .trim();
  const parsed = Number(stripped);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseNullablePct(raw: string): number | null {
  const clean = raw.trim();
  if (!clean || clean === '-' || clean === '#DIV/0!' || clean === '#N/A' || clean === '#VALUE!') {
    return null;
  }
  const stripped = clean.replace(/[▲▼+%]/g, '').replace(/,/g, '').trim();
  const parsed = Number(stripped);
  return Number.isFinite(parsed) ? parsed : null;
}

function shortMonthName(label: string): string {
  const firstWord = label.split(' ')[0] ?? label;
  return firstWord.slice(0, 3);
}

function findRowContaining(
  grid: string[][],
  col: number,
  matcher: string | RegExp,
  startRow = 0,
  endRow = grid.length - 1
): number {
  const limit = Math.min(endRow, grid.length - 1);
  for (let r = startRow; r <= limit; r++) {
    const val = cell(grid, r, col);
    if (!val) continue;
    if (typeof matcher === 'string') {
      if (val.toLowerCase() === matcher.toLowerCase()) return r;
    } else if (matcher.test(val)) {
      return r;
    }
  }
  return -1;
}

function parseBreakdownBlock(
  grid: string[][],
  headerRow: number,
  nameCol: number,
  amountCol: number,
  pctCol?: number
): BreakdownItem[] {
  if (headerRow < 0) return [];
  const items: BreakdownItem[] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const name = cell(grid, r, nameCol);
    const amountRaw = cell(grid, r, amountCol);
    if (!name && !amountRaw) break;
    if (name.toLowerCase() === 'total') break;
    if (!name) continue;
    items.push({
      name,
      amount: parseNum(amountRaw),
      sharePct: pctCol !== undefined && cell(grid, r, pctCol) ? parseNullablePct(cell(grid, r, pctCol)) : null,
    });
  }
  return items;
}

function parseGrowthBlock(
  grid: string[][],
  headerRow: number,
  nameCol: number,
  contributionCol?: number
): { rows: GrowthComparisonRow[]; total: GrowthComparisonRow } {
  const rows: GrowthComparisonRow[] = [];
  let total: GrowthComparisonRow = {
    name: 'Total',
    currentSales: 0,
    lastMonthSales: 0,
    momPct: null,
    lastYearSameMonthSales: 0,
    yoyPct: null,
    contributionPct: 100,
  };
  if (headerRow < 0) return { rows, total };

  for (let r = headerRow + 1; r < grid.length; r++) {
    const name = cell(grid, r, nameCol);
    const currentRaw = cell(grid, r, nameCol + 1);
    if (!name && !currentRaw) break;
    if (!name) continue;
    const item: GrowthComparisonRow = {
      name,
      currentSales: parseNum(currentRaw),
      lastMonthSales: parseNum(cell(grid, r, nameCol + 2)),
      momPct: parseNullablePct(cell(grid, r, nameCol + 3)),
      lastYearSameMonthSales: parseNum(cell(grid, r, nameCol + 4)),
      yoyPct: parseNullablePct(cell(grid, r, nameCol + 5)),
      contributionPct:
        contributionCol !== undefined ? parseNullablePct(cell(grid, r, contributionCol)) : null,
    };
    if (name.toLowerCase() === 'total') {
      total = item;
      break;
    }
    rows.push(item);
  }
  return { rows, total };
}

function parseB2BAccountSection(
  grid: string[][],
  headerRow: number,
  segment: B2BAccountRow['segment']
): B2BAccountRow[] {
  if (headerRow < 0) return [];
  const rows: B2BAccountRow[] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const name = cell(grid, r, 20);
    const currentRaw = cell(grid, r, 21);
    if (!name && !currentRaw) break;
    if (!name) continue;
    if (name.toLowerCase() === 'total') break;

    const tierRaw = cell(grid, r, 19);
    const tierParsed = tierRaw ? parseNum(tierRaw) : 0;
    rows.push({
      segment,
      tier: tierRaw && tierParsed > 0 ? tierParsed : null,
      name,
      currentSales: parseNum(currentRaw),
      lastMonthSales: parseNum(cell(grid, r, 22)),
      momPct: parseNullablePct(cell(grid, r, 23)),
      lastYearSameMonthSales: parseNum(cell(grid, r, 24)),
      yoyPct: parseNullablePct(cell(grid, r, 25)),
      saName: cell(grid, r, 26) || 'Unassigned',
      isOfficial: cell(grid, r, 27).toLowerCase() === 'official',
      saNew: cell(grid, r, 28),
      avgOrder: parseNum(cell(grid, r, 29)),
    });
  }
  return rows;
}

function parseStaffTrendBlock(
  grid: string[][],
  headerRow: number,
  nameCol = 31
): { rows: StaffMonthlyTrendRow[]; total: StaffMonthlyTrendRow } {
  const rows: StaffMonthlyTrendRow[] = [];
  let total: StaffMonthlyTrendRow = {
    staffName: 'Total',
    months: Array(12).fill(0),
    totalSales: 0,
    averageSales: 0,
  };
  if (headerRow < 0) return { rows, total };

  for (let r = headerRow + 1; r < grid.length; r++) {
    const name = cell(grid, r, nameCol);
    if (!name) break;
    const months = Array.from({ length: 12 }, (_, idx) => parseNum(cell(grid, r, nameCol + 1 + idx)));
    const totalSales = parseNum(cell(grid, r, nameCol + 13));
    const avgRaw = cell(grid, r, nameCol + 14);
    const entry: StaffMonthlyTrendRow = {
      staffName: name,
      months,
      totalSales,
      averageSales: avgRaw ? parseNum(avgRaw) : totalSales / 12,
    };
    if (name.toLowerCase() === 'total') {
      total = entry;
      break;
    }
    rows.push(entry);
  }
  return { rows, total };
}

function parseMonthlySeriesBlock(
  grid: string[][],
  headerRow: number,
  nameCol: number
): MonthlySeriesRow[] {
  if (headerRow < 0) return [];
  const rows: MonthlySeriesRow[] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const name = cell(grid, r, nameCol);
    if (!name) break;
    if (name.toLowerCase() === 'platform' || name.toLowerCase() === 'sales representative') break;
    const months = Array.from({ length: 12 }, (_, idx) => parseNum(cell(grid, r, nameCol + 1 + idx)));
    rows.push({
      name,
      months,
      total: parseNum(cell(grid, r, nameCol + 13)),
      average: parseNum(cell(grid, r, nameCol + 14)),
    });
  }
  return rows;
}

function parseNamedCounts(
  grid: string[][],
  headerRow: number,
  nameCol: number,
  valCol: number
): NamedCountRow[] {
  if (headerRow < 0) return [];
  const rows: NamedCountRow[] = [];
  for (let r = headerRow + 1; r < grid.length; r++) {
    const name = cell(grid, r, nameCol);
    const valRaw = cell(grid, r, valCol);
    if (!name) break;
    if (
      name.toLowerCase() === 'total' ||
      name.toLowerCase().startsWith('staff ') ||
      name.toLowerCase().startsWith('labour cost') ||
      name.toLowerCase() === 'payment type'
    ) {
      break;
    }
    rows.push({
      name,
      value: parseNum(valRaw),
    });
  }
  return rows;
}

export function parseMasterReportCsv(csvText: string, sourceName = 'Sales Performance Report 2026 (Master).csv'): MasterSalesReport {
  const grid = parseCsvGrid(csvText);

  const reportTitle = cell(grid, 1, 1) || 'SALES REPORT';
  const totalSales = parseNum(cell(grid, 1, 4));
  const periodLabel = cell(grid, 6, 1) || 'Current Period';
  const startDate = cell(grid, 14, 2) || cell(grid, 14, 0);
  const endDate = cell(grid, 15, 2) || cell(grid, 15, 0);

  const b2bAmount = parseNum(cell(grid, 7, 4)) || parseNum(cell(grid, 18, 2));
  const b2cOnlineAmount = parseNum(cell(grid, 7, 7));
  const b2cOfflineAmount = parseNum(cell(grid, 7, 10)) || parseNum(cell(grid, 20, 2));

  const divisions = {
    b2b: {
      label: cell(grid, 6, 4) || 'Sales Dealer (B2B)',
      amount: b2bAmount,
      sharePct: parseNum(cell(grid, 18, 4)),
    },
    b2cOnline: {
      label: cell(grid, 6, 7) || 'Sales Online (B2C)',
      amount: b2cOnlineAmount,
      sharePct: parseNum(cell(grid, 18, 7)),
    },
    b2cOffline: {
      label: cell(grid, 6, 10) || 'Sales Offline (B2C)',
      amount: b2cOfflineAmount,
      sharePct: parseNum(cell(grid, 18, 10)),
    },
  };

  // Monthly 2025 & 2026 (Cols 1-3)
  const monthly2025Row = findRowContaining(grid, 1, 'Sales By Month 2025', 15, 35);
  const monthly2025: MonthlyAmountRow[] = [];
  let monthly2025Total = 0;
  if (monthly2025Row >= 0) {
    for (let r = monthly2025Row + 1; r < grid.length; r++) {
      const mLabel = cell(grid, r, 1);
      if (!mLabel) break;
      if (mLabel.toLowerCase() === 'total') {
        monthly2025Total = parseNum(cell(grid, r, 2));
        break;
      }
      monthly2025.push({
        month: mLabel,
        shortMonth: shortMonthName(mLabel),
        amount: parseNum(cell(grid, r, 2)),
        sharePct: parseNum(cell(grid, r, 3)),
      });
    }
  }

  const monthly2026Row = findRowContaining(grid, 1, 'Sales By Month 2026', 30, 50);
  const monthly2026: MonthlyAmountRow[] = [];
  let monthly2026Total = 0;
  if (monthly2026Row >= 0) {
    for (let r = monthly2026Row + 1; r < grid.length; r++) {
      const mLabel = cell(grid, r, 1);
      if (!mLabel) break;
      if (mLabel.toLowerCase() === 'total') {
        monthly2026Total = parseNum(cell(grid, r, 2));
        break;
      }
      monthly2026.push({
        month: mLabel,
        shortMonth: shortMonthName(mLabel),
        amount: parseNum(cell(grid, r, 2)),
        sharePct: parseNum(cell(grid, r, 3)),
      });
    }
  }

  // Headline Cols 4-12 Breakdowns
  const b2bCatRow = findRowContaining(grid, 4, 'Category', 18, 30);
  const b2bBranchesRow = findRowContaining(grid, 4, 'Branches', 25, 38);
  const b2bFranchiseRow = findRowContaining(grid, 4, 'Franchise', 38, 50);
  const b2bStaffRow = findRowContaining(grid, 4, 'Sales Representative', 40, 55);

  const b2bCategories = parseBreakdownBlock(grid, b2bCatRow, 4, 5, 6);
  const b2bBranchesList = parseBreakdownBlock(grid, b2bBranchesRow, 4, 5);
  const b2bFranchiseList = parseBreakdownBlock(grid, b2bFranchiseRow, 4, 5);
  const b2bStaffBreakdown = parseBreakdownBlock(grid, b2bStaffRow, 4, 5, 6);

  const onlineCatRow = findRowContaining(grid, 7, 'Category', 18, 28);
  const onlineCostRow1 = findRowContaining(grid, 7, 'Category', 28, 36);
  const onlineCostRow2 = findRowContaining(grid, 7, 'Category', 35, 42);
  const onlineStaffRow = findRowContaining(grid, 7, 'Sales Representative', 36, 48);

  const onlinePlatforms = parseBreakdownBlock(grid, onlineCatRow, 7, 8, 9);
  const onlineOtherCosts = [
    ...parseBreakdownBlock(grid, onlineCostRow1, 7, 8),
    ...parseBreakdownBlock(grid, onlineCostRow2, 7, 8),
  ];
  const onlineStaffBreakdown = parseBreakdownBlock(grid, onlineStaffRow, 7, 8);

  const offlineCatRow = findRowContaining(grid, 10, 'Category', 18, 28);
  const offlineStaffRow = findRowContaining(grid, 10, 'Sales Representative', 22, 32);
  const offlineRetailAmount =
    offlineCatRow >= 0 ? parseNum(cell(grid, offlineCatRow + 1, 11)) : b2cOfflineAmount;
  const offlineStaffBreakdown = parseBreakdownBlock(grid, offlineStaffRow, 10, 11, 12);

  // Panel 2: Overall Growth Performance (Col 13-18)
  const ogSummaryRow = findRowContaining(grid, 13, 'Summary', 4, 15);
  const ogBranchesRow = findRowContaining(grid, 13, 'Branches', 12, 24);
  const ogFranchiseRow = findRowContaining(grid, 13, 'Branches', 28, 40);
  const ogEcomRow = findRowContaining(grid, 13, 'E-Commerce', 32, 44);
  const ogOfflineRow = findRowContaining(grid, 13, 'Offline Retail', 42, 54);
  const ogRepB2BRow = findRowContaining(grid, 13, 'Sales Representative (B2B)', 44, 58);
  const ogRepB2COnRow = findRowContaining(grid, 13, 'Sales Representative (B2C Online)', 60, 78);
  const ogRepB2COffRow = findRowContaining(grid, 13, 'Sales Representative (B2C Offline)', 75, 90);

  const ogSummary = parseGrowthBlock(grid, ogSummaryRow, 13);
  const ogBranches = parseGrowthBlock(grid, ogBranchesRow, 13);
  const ogFranchise = parseGrowthBlock(grid, ogFranchiseRow, 13);
  const ogEcom = parseGrowthBlock(grid, ogEcomRow, 13);
  const ogOffline = parseGrowthBlock(grid, ogOfflineRow, 13);
  const ogRepB2B = parseGrowthBlock(grid, ogRepB2BRow, 13);
  const ogRepB2COn = parseGrowthBlock(grid, ogRepB2COnRow, 13);
  const ogRepB2COff = parseGrowthBlock(grid, ogRepB2COffRow, 13);

  // Panel 3: B2B Growth & Directory (Cols 19-29)
  const b2bSummaryRow = findRowContaining(grid, 20, 'Summary', 4, 15);
  const b2bDirBranchesRow = findRowContaining(grid, 20, 'Branches', 10, 22);
  const b2bDirFrancaisRow = findRowContaining(grid, 20, 'Francais', 24, 34);
  const b2bDirDealerHqRow = findRowContaining(grid, 20, 'Dealer HQ', 28, 40);
  const b2bDirDealerRow = findRowContaining(grid, 20, 'Dealer', 50, 70);

  const b2bSummaryBlock = parseGrowthBlock(grid, b2bSummaryRow, 20, 26);
  const accounts: B2BAccountRow[] = [
    ...parseB2BAccountSection(grid, b2bDirBranchesRow, 'Branch'),
    ...parseB2BAccountSection(grid, b2bDirFrancaisRow, 'Franchise'),
    ...parseB2BAccountSection(grid, b2bDirDealerHqRow, 'Dealer HQ'),
    ...parseB2BAccountSection(grid, b2bDirDealerRow, 'Dealer'),
  ];

  // Panel 4: Staff Monthly Trends & Targets (Cols 31-47)
  const stB2BRow = findRowContaining(grid, 31, 'Staff B2B', 4, 15);
  const stB2COnRow = findRowContaining(grid, 31, 'Staff B2C Online', 14, 24);
  const stB2COffRow = findRowContaining(grid, 31, 'Staff B2C Offline', 26, 36);

  const stB2B = parseStaffTrendBlock(grid, stB2BRow, 31);
  const stB2COn = parseStaffTrendBlock(grid, stB2COnRow, 31);
  const stB2COff = parseStaffTrendBlock(grid, stB2COffRow, 31);

  const targetRow = findRowContaining(grid, 38, 'Target', 36, 46);
  const annualTarget = {
    target: targetRow >= 0 ? parseNum(cell(grid, targetRow, 39)) : 25500000,
    currentSales: targetRow >= 0 ? parseNum(cell(grid, targetRow + 1, 39)) : totalSales,
    outstanding: targetRow >= 0 ? parseNum(cell(grid, targetRow + 2, 39)) : 0,
    contributionPct: targetRow >= 0 ? parseNum(cell(grid, targetRow + 3, 39)) : divisions.b2b.sharePct,
    salesTargetDealer: targetRow >= 0 ? parseNum(cell(grid, targetRow + 4, 39)) : 0,
  };

  const teamTableHeaderRow = findRowContaining(grid, 38, 'Team', 42, 54);
  const activeDealerTeams: ActiveDealerTeamRow[] = [];
  let activeDealerTotal: ActiveDealerTeamRow = {
    team: 'Total',
    dealers: 0,
    activeDealers: 0,
    activeRatePct: 0,
    contributionPct: 100,
    balanceTarget: 0,
    remainingMonths: 0,
    targetPerMonth: 0,
    remainingDays: 0,
    targetPerDay: 0,
  };
  if (teamTableHeaderRow >= 0) {
    for (let r = teamTableHeaderRow + 1; r < grid.length; r++) {
      const team = cell(grid, r, 38);
      if (!team) break;
      const item: ActiveDealerTeamRow = {
        team,
        dealers: parseNum(cell(grid, r, 39)),
        activeDealers: parseNum(cell(grid, r, 40)),
        activeRatePct: parseNum(cell(grid, r, 41)),
        contributionPct: parseNum(cell(grid, r, 42)),
        balanceTarget: parseNum(cell(grid, r, 43)),
        remainingMonths: parseNum(cell(grid, r, 44)),
        targetPerMonth: parseNum(cell(grid, r, 45)),
        remainingDays: parseNum(cell(grid, r, 46)),
        targetPerDay: parseNum(cell(grid, r, 47)),
      };
      if (team.toLowerCase() === 'total') {
        activeDealerTotal = item;
        break;
      }
      activeDealerTeams.push(item);
    }
  }

  // Monthly Target blocks (Jan..Dec 2026 in Cols 31-36)
  const monthlyTargets: MonthlyTargetBlock[] = [];
  for (let r = 34; r < grid.length; r++) {
    const col31 = cell(grid, r, 31);
    const col32 = cell(grid, r, 32);
    if (col32 === 'Target' && MONTHS_2026.includes(col31)) {
      const rows: StaffTargetRow[] = [];
      for (let sr = r + 1; sr < grid.length; sr++) {
        const staffName = cell(grid, sr, 31);
        if (!staffName || MONTHS_2026.includes(staffName)) break;
        rows.push({
          staffName,
          target: parseNum(cell(grid, sr, 32)),
          achievement: parseNum(cell(grid, sr, 33)),
          achievePct: parseNum(cell(grid, sr, 34)),
          outstandingRM: parseNum(cell(grid, sr, 35)),
          outstandingPct: parseNum(cell(grid, sr, 36)),
        });
      }
      const totalTarget = rows.reduce((s, item) => s + item.target, 0);
      const totalAchievement = rows.reduce((s, item) => s + item.achievement, 0);
      const totalAchievePct = totalTarget > 0 ? (totalAchievement / totalTarget) * 100 : 0;
      monthlyTargets.push({
        monthLabel: col31,
        rows,
        totalTarget,
        totalAchievement,
        totalAchievePct,
      });
    }
  }

  // Panel 5: Marketplace & Retail Offline (Cols 49-79)
  const mktSalesHeader = findRowContaining(grid, 49, 'Platform', 4, 12);
  const mktOrdersHeader = findRowContaining(grid, 49, 'Platform', 11, 18);
  const mktCrHeader = findRowContaining(grid, 49, 'Platform', 17, 25);
  const mktSummaryHeader = findRowContaining(grid, 49, 'Platform', 25, 34);

  const mktMonthlySales = parseMonthlySeriesBlock(grid, mktSalesHeader, 49);
  const mktMonthlyOrders = parseMonthlySeriesBlock(grid, mktOrdersHeader, 49);
  const mktMonthlyCR = parseMonthlySeriesBlock(grid, mktCrHeader, 49);

  const mktPeriodSummary: MarketplacePeriodSummaryRow[] = [];
  if (mktSummaryHeader >= 0) {
    for (let r = mktSummaryHeader + 1; r < grid.length; r++) {
      const platform = cell(grid, r, 49);
      if (!platform) break;
      mktPeriodSummary.push({
        platform,
        salesRM: parseNum(cell(grid, r, 50)),
        adSpend: parseNum(cell(grid, r, 51)),
        crPct: parseNum(cell(grid, r, 52)),
        totalOrders: parseNum(cell(grid, r, 53)),
        cpa: parseNum(cell(grid, r, 54)),
        roas: parseNum(cell(grid, r, 56)),
        totalCompleted: parseNum(cell(grid, r, 57)),
        totalCanceled: parseNum(cell(grid, r, 58)),
        canceledPct: parseNum(cell(grid, r, 59)),
        avTotalSalesYear: parseNum(cell(grid, r, 60)),
        avSalesPerOrder: parseNum(cell(grid, r, 61)),
      });
    }
  }

  const retSalesHeader = findRowContaining(grid, 65, 'Sales Representative', 4, 12);
  const retQtyHeader = findRowContaining(grid, 65, 'Sales Representative', 11, 18);
  const retConvHeader = findRowContaining(grid, 65, 'Sales Representative', 17, 25);

  const retMonthlySales = parseMonthlySeriesBlock(grid, retSalesHeader, 65);
  const retMonthlyQty = parseMonthlySeriesBlock(grid, retQtyHeader, 65);
  const retConversion: RetailRepConversionRow[] = [];
  if (retConvHeader >= 0) {
    for (let r = retConvHeader + 1; r < grid.length; r++) {
      const rep = cell(grid, r, 65);
      if (!rep) break;
      retConversion.push({
        salesRep: rep,
        salesRM: parseNum(cell(grid, r, 66)),
        adSpend: parseNum(cell(grid, r, 67)),
        crPct: parseNum(cell(grid, r, 68)),
        totalLeads: parseNum(cell(grid, r, 69)),
        cpa: parseNum(cell(grid, r, 70)),
        roas: parseNum(cell(grid, r, 71)),
        totalConversion: parseNum(cell(grid, r, 72)),
        totalNonConversion: parseNum(cell(grid, r, 73)),
        nonConversionPct: parseNum(cell(grid, r, 74)),
        asvRM: parseNum(cell(grid, r, 75)),
        aovRM: parseNum(cell(grid, r, 76)),
        aqvQty: parseNum(cell(grid, r, 77)),
      });
    }
  }

  // Panel 6: Workshop & Leads (Cols 127-153)
  const svcHeader = findRowContaining(grid, 127, 'Service Type Performance', 24, 34);
  const bayHeader = findRowContaining(grid, 130, 'Workshop Performance', 24, 34);
  const labourBayHeader = findRowContaining(grid, 130, 'Labour Cost & Installation', 30, 38);
  const staffApptHeader = findRowContaining(grid, 127, 'Staff Appointment Representative', 30, 40);
  const staffWkHeader = findRowContaining(grid, 130, 'Staff Workshop (Service Charges)', 34, 42);
  const carBrandHeader = findRowContaining(grid, 133, 'Car Brand Service', 24, 34);
  const prodPurchaseHeader = findRowContaining(grid, 136, 'Product Purchase', 24, 34);
  const paymentHeader = findRowContaining(grid, 133, 'Payment Type', 42, 52);
  const carModelHeader = findRowContaining(grid, 139, 'Car Model', 24, 34);
  const leadPlatHeader = findRowContaining(grid, 146, 'Platform Leads', 24, 34);
  const leadStateHeader = findRowContaining(grid, 149, 'Lead Reach Area By State', 24, 34);
  const leadTypeHeader = findRowContaining(grid, 152, 'Type Of Lead', 24, 34);

  return {
    sourceName,
    reportTitle,
    periodLabel,
    startDate,
    endDate,
    totalSales,
    divisions,
    monthly2025,
    monthly2025Total,
    monthly2026,
    monthly2026Total,
    b2bCategories,
    b2bBranchesList,
    b2bFranchiseList,
    b2bStaffBreakdown,
    onlinePlatforms,
    onlineOtherCosts,
    onlineStaffBreakdown,
    offlineRetailAmount,
    offlineStaffBreakdown,
    overallGrowth: {
      summary: ogSummary.rows,
      total: ogSummary.total,
      branches: ogBranches.rows,
      franchise: ogFranchise.rows,
      ecommerce: ogEcom.rows,
      offlineRetail: ogOffline.rows,
      repB2B: ogRepB2B.rows,
      repB2COnline: ogRepB2COn.rows,
      repB2COffline: ogRepB2COff.rows,
    },
    b2bGrowth: {
      summary: b2bSummaryBlock.rows,
      total: b2bSummaryBlock.total,
      accounts,
    },
    staffTrends: {
      months: MONTH_SHORT_LABELS,
      b2b: stB2B.rows,
      b2bTotal: stB2B.total,
      b2cOnline: stB2COn.rows,
      b2cOnlineTotal: stB2COn.total,
      b2cOffline: stB2COff.rows,
      b2cOfflineTotal: stB2COff.total,
    },
    annualTarget,
    activeDealerTeams,
    activeDealerTotal,
    monthlyTargets,
    marketplace: {
      monthlySales: mktMonthlySales,
      monthlyOrders: mktMonthlyOrders,
      monthlyCR: mktMonthlyCR,
      periodSummary: mktPeriodSummary,
    },
    retailOffline: {
      monthlySales: retMonthlySales,
      monthlyQty: retMonthlyQty,
      repConversion: retConversion,
    },
    workshopAndLeads: {
      totalCustomerVisit: parseNum(cell(grid, 8, 127)),
      appointmentCount: parseNum(cell(grid, 13, 127)),
      walkInCount: parseNum(cell(grid, 18, 127)),
      totalHours: /^#/.test(cell(grid, 8, 130)) ? '—' : cell(grid, 8, 130) || '0:00:00',
      avgInstallTime: /^#/.test(cell(grid, 13, 130)) || !cell(grid, 13, 130) ? '—' : cell(grid, 13, 130),
      labourCost: parseNum(cell(grid, 18, 130)),
      avgSpendHQ: parseNum(cell(grid, 23, 127)),
      totalVehicleQty: parseNum(cell(grid, 23, 130)),
      serviceTypes: parseNamedCounts(grid, svcHeader, 127, 128),
      workshopBays: parseNamedCounts(grid, bayHeader, 130, 131),
      labourByBay: parseNamedCounts(grid, labourBayHeader, 130, 131),
      staffAppointment: parseNamedCounts(grid, staffApptHeader, 127, 128),
      staffWorkshop: parseNamedCounts(grid, staffWkHeader, 130, 131),
      carBrands: parseNamedCounts(grid, carBrandHeader, 133, 134),
      productPurchases: parseNamedCounts(grid, prodPurchaseHeader, 136, 137),
      paymentTypes: parseNamedCounts(grid, paymentHeader, 133, 134),
      carModels: parseNamedCounts(grid, carModelHeader, 139, 140),
      leadTotals: {
        totalProspect: parseNum(cell(grid, 8, 146)),
        totalLeads: parseNum(cell(grid, 8, 149)),
        totalCustomer: parseNum(cell(grid, 8, 152)),
        tiktok: parseNum(cell(grid, 18, 146)),
        meta: parseNum(cell(grid, 18, 149)),
        youtube: parseNum(cell(grid, 18, 152)),
        google: parseNum(cell(grid, 13, 149)),
        billboard: parseNum(cell(grid, 23, 146)),
        event: parseNum(cell(grid, 23, 149)),
        referral: parseNum(cell(grid, 23, 152)),
      },
      leadPlatforms: parseNamedCounts(grid, leadPlatHeader, 146, 147),
      leadStates: parseNamedCounts(grid, leadStateHeader, 149, 150),
      leadTypes: parseNamedCounts(grid, leadTypeHeader, 152, 153),
    },
  };
}

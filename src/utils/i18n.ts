import type { Language } from '../types/sales';

export function formatRM(value: number, decimals = 2): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-MY', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return value < 0 ? `-RM ${formatted}` : `RM ${formatted}`;
}

export function formatCompactRM(value: number): string {
  const abs = Math.abs(value);
  const prefix = value < 0 ? '-RM ' : 'RM ';
  if (abs >= 1_000_000) return `${prefix}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${prefix}${(abs / 1_000).toFixed(1)}k`;
  return `${prefix}${abs.toFixed(0)}`;
}

export function formatPct(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}

export const COPY = {
  en: {
    brand: 'Mr. Absorber',
    departmentLabel: 'Sales Department',
    reportTitle: 'Sales Performance Report',
    navOverview: 'Overview',
    navProducts: 'Products & SKUs',
    navTeam: 'Team & Branches',
    navTransactions: 'Transactions',
    navSheet: 'Import Sheet',
    importSheetBtn: 'Import Sheet',
    exportCsvBtn: 'Export CSV',
    printReportBtn: 'Print Report',
    periodAll: 'All Dates',
    periodThisMonth: 'This Month',
    periodLastMonth: 'Last Month',
    periodLast30: 'Last 30 Days',
    periodLast90: 'Last 90 Days',
    periodCustom: 'Custom Range',
    allBranches: 'All Branches',
    allChannels: 'All Channels',
    allCategories: 'All Categories',
    allSalespeople: 'All Staff',
    allStatuses: 'All Statuses',
    resetFilters: 'Reset Filters',
    kpiRevenue: 'Net Sales Revenue',
    kpiProfit: 'Gross Profit & Margin',
    kpiTarget: 'Target Attainment',
    kpiOrders: 'Orders & Units Sold',
    kpiAov: 'Avg Order Value',
    noCostMapped: 'No cost column in sheet',
    revenueTrend: 'Sales Trend',
    channelMix: 'Channel Performance',
    branchPerf: 'Branch Performance',
    topProducts: 'Top Selling Products & SKUs',
    teamLeaderboard: 'Sales Team Leaderboard',
    executiveNotes: 'Key Findings',
    pendingValue: 'Pending Orders',
    cancelledValue: 'Cancelled / Refunded',
    emptyTitle: 'No sales records match your current filters',
    emptyDesc: 'Adjust the date range, branch, or search filter, or import a new sales sheet.',
  },
  bm: {
    brand: 'Mr. Absorber',
    departmentLabel: 'Jabatan Jualan',
    reportTitle: 'Laporan Prestasi Jualan',
    navOverview: 'Ringkasan',
    navProducts: 'Produk & SKU',
    navTeam: 'Pasukan & Cawangan',
    navTransactions: 'Transaksi',
    navSheet: 'Import Sheet',
    importSheetBtn: 'Import Sheet',
    exportCsvBtn: 'Eksport CSV',
    printReportBtn: 'Cetak Laporan',
    periodAll: 'Semua Tarikh',
    periodThisMonth: 'Bulan Ini',
    periodLastMonth: 'Bulan Lepas',
    periodLast30: '30 Hari Terakhir',
    periodLast90: '90 Hari Terakhir',
    periodCustom: 'Tarikh Pilihan',
    allBranches: 'Semua Cawangan',
    allChannels: 'Semua Saluran',
    allCategories: 'Semua Kategori',
    allSalespeople: 'Semua Staf',
    allStatuses: 'Semua Status',
    resetFilters: 'Set Semula Penapis',
    kpiRevenue: 'Jumlah Jualan Bersih',
    kpiProfit: 'Untung Kasar & Margin',
    kpiTarget: 'Pencapaian Sasaran',
    kpiOrders: 'Pesanan & Unit Terjual',
    kpiAov: 'Purata Nilai Pesanan',
    noCostMapped: 'Tiada kolum modal dalam sheet',
    revenueTrend: 'Trend Jualan',
    channelMix: 'Prestasi Saluran Jualan',
    branchPerf: 'Prestasi Cawangan',
    topProducts: 'Produk & SKU Terlaris',
    teamLeaderboard: 'Kedudukan Pasukan Jualan',
    executiveNotes: 'Ringkasan Utama',
    pendingValue: 'Pesanan Belum Selesai',
    cancelledValue: 'Batal / Pulangan',
    emptyTitle: 'Tiada rekod jualan sepadan dengan penapis',
    emptyDesc: 'Ubah julat tarikh, cawangan, atau carian, atau import fail sheet baharu.',
  },
} as const;

export function getCopy(lang: Language) {
  return COPY[lang];
}

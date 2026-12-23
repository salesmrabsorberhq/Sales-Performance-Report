import type {
  CanonicalField,
  ColumnMapping,
  NonSalesCategory,
  SaleRecord,
  SalesDivision,
} from '../types/sales';
import type { DailyHQEntry } from '../types/masterReport';
import {
  inferCategoryFromProduct,
  normalizeOrderStatus,
  normalizeSheetDate,
  parseCurrencyNumber,
} from './sheetParser';
import { parseDailyHQRows } from './dailyHQParser';

const CLAIM_WARRANTY_RE = /\b(claim\s*[&/+-]?\s*warranty|warranty\s*claim|claim|warranty|waranti|tuntutan|defective|replacement\s*claim)\b/i;
const MARKETING_RE = /\b(marketing|pemasaran|iklan|promosi|promotion|sponsorship|sponsor|free\s*gift|giveaway|foc|sample)\b/i;
const PRS_RE = /\bprs\b/i;

export function classifyNonSalesCategory(fields: {
  category?: string;
  channel?: string;
  product?: string;
  status?: string;
  extraText?: string;
}): NonSalesCategory | null {
  const candidates = [
    fields.category,
    fields.channel,
    fields.product,
    fields.status,
    fields.extraText,
  ]
    .filter(Boolean)
    .join(' | ');

  if (!candidates.trim()) return null;
  if (CLAIM_WARRANTY_RE.test(candidates)) return 'Claim & Warranty';
  if (MARKETING_RE.test(candidates)) return 'Marketing';
  if (PRS_RE.test(candidates)) return 'PRS';
  return null;
}

export function classifySalesDivision(fields: {
  channel?: string;
  category?: string;
  branch?: string;
}): SalesDivision {
  const combined = `${fields.channel ?? ''} ${fields.category ?? ''} ${fields.branch ?? ''}`.toLowerCase();

  if (
    /\b(online|e[-\s]?commerce|ecommerce|shopee|tiktok|tikttok|lazada|website|webstore|marketplace|b2c\s*online|proxist)\b/i.test(
      combined
    )
  ) {
    return 'Sales Online (B2C)';
  }

  if (
    /\b(offline|workshop|retail|walk[-\s]?in|bengkel|b2c\s*offline|hq\s*store|hq\s*workshop)\b/i.test(
      combined
    )
  ) {
    return 'Sales Offline (B2C)';
  }

  return 'Sales Dealer (B2B)';
}

export interface TargetTabSpec {
  id: string;
  expectedName: string;
  aliases: string[];
  defaultChannel: string;
  defaultBranch: string;
  defaultCategory?: string;
}

export const TARGET_REPORT_TABS: TargetTabSpec[] = [
  {
    id: 'tiktok',
    expectedName: 'Data TiktTok',
    aliases: ['data tikttok', 'data tiktok', 'tiktok', 'tikttok'],
    defaultChannel: 'TikTok',
    defaultBranch: 'E-Commerce HQ',
  },
  {
    id: 'shopee_prv',
    expectedName: 'Data Shopee PRV',
    aliases: ['data shopee prv', 'shopee prv'],
    defaultChannel: 'Shopee PRV',
    defaultBranch: 'E-Commerce HQ',
  },
  {
    id: 'shopee_team',
    expectedName: 'Data Shopee Mr. Absorber Team',
    aliases: ['data shopee mr. absorber team', 'data shopee mr absorber team', 'shopee mr absorber team', 'data shopee proxist'],
    defaultChannel: 'Shopee Mr. Absorber Team',
    defaultBranch: 'E-Commerce HQ',
  },
  {
    id: 'shopee_proexpert',
    expectedName: 'Data Shopee Proexpert',
    aliases: ['data shopee proexpert', 'shopee proexpert'],
    defaultChannel: 'Shopee Proexpert',
    defaultBranch: 'E-Commerce HQ',
  },
  {
    id: 'data_1',
    expectedName: 'Data 1',
    aliases: ['data 1', 'data1'],
    defaultChannel: 'Dealer / B2B',
    defaultBranch: 'Main HQ',
  },
  {
    id: 'daily_hq',
    expectedName: 'Data Daily Sales Report HQ',
    aliases: ['data daily sales report hq', 'daily sales report hq', 'daily sales report'],
    defaultChannel: 'Workshop (Retail)',
    defaultBranch: 'HQ Workshop',
  },
];

export interface TabIngestionSummary {
  specId: string;
  expectedName: string;
  matchedSheetTitle: string | null;
  found: boolean;
  rawRowCount: number;
  recordCount: number;
  totalRevenue: number;
  nonSalesRevenue: number;
  nonSalesCount: number;
  minDate: string | null;
  maxDate: string | null;
}

export interface MultiTabParseResult {
  spreadsheetTitle: string;
  records: SaleRecord[];
  data1Records: SaleRecord[];
  data1Found: boolean;
  dailyHQEntries: DailyHQEntry[];
  dailyHQFound: boolean;
  tabSummaries: TabIngestionSummary[];
  hasCostData: boolean;
  syncedAt: string;
}

const SHEET_FIELD_SYNONYMS: Record<CanonicalField, string[]> = {
  id: [
    'order id',
    'order sn',
    'invoice no',
    'no invois',
    'doc no',
    'document no',
    'no resit',
    'invoice',
    'receipt',
    'resit',
    'ref no',
    'ref',
    'transaction id',
    'order no',
    'no bil',
    'tracking id',
  ],
  date: [
    'order creation time',
    'order created time',
    'created time',
    'paid time',
    'order paid time',
    'payment time',
    'invoice date',
    'tarikh invois',
    'tarikh jualan',
    'tarikh bayaran',
    'tarikh',
    'date',
    'order date',
    'sale date',
    'created at',
    'transaction date',
    'timestamp',
  ],
  branch: ['branch', 'cawangan', 'outlet', 'lokasi', 'location', 'store', 'warehouse', 'workshop', 'region'],
  salesperson: [
    'sales rep',
    'sales representative',
    'salesperson',
    'nama staff',
    'staff',
    'sa name',
    'sa new',
    'sa',
    'wakil jualan',
    'agent',
    'pic',
    'advisor',
    'seller',
    'team',
  ],
  channel: [
    'channel',
    'platform',
    'saluran',
    'source',
    'sumber',
    'division',
    'segmen',
    'segment',
    'medium',
    'marketplace',
    'shop',
    'kedai',
  ],
  category: ['category', 'kategori', 'jenis', 'type', 'product group', 'group'],
  product: [
    'product name',
    'nama produk',
    'item name',
    'variation name',
    'variation',
    'product',
    'sku name',
    'seller sku',
    'sku',
    'item',
    'produk',
    'barang',
    'service',
    'description',
  ],
  vehicleModel: ['vehicle model', 'car model', 'model kereta', 'vehicle', 'car', 'kereta'],
  customer: [
    'buyer username',
    'recipient name',
    'customer name',
    'nama pelanggan',
    'dealer name',
    'company name',
    'nama syarikat',
    'account name',
    'dealer',
    'company',
    'customer',
    'pelanggan',
    'client',
    'buyer',
  ],
  qty: ['quantity', 'kuantiti', 'qty', 'unit', 'units', 'pcs', 'bil', 'jumlah unit', 'total qty'],
  unitPrice: ['deal price', 'unit price', 'harga seunit', 'original price', 'price', 'harga', 'rate'],
  revenue: [
    'order total',
    'grand total',
    'total amount',
    'buyer payment',
    'merchandise subtotal',
    'order amount',
    'sku subtotal after discount',
    'jumlah rm',
    'total sales rm',
    'total sales',
    'net sales rm',
    'net sales',
    'nett sales',
    'nett amount',
    'gross sales',
    'sales amount',
    'sales rm',
    'amount rm',
    'total rm',
    'total price',
    'jualan rm',
    'revenue',
    'jualan',
    'jumlah',
    'subtotal',
    'sales',
    'amount',
    'total',
  ],
  cost: ['cost', 'cogs', 'modal', 'harga modal', 'kos', 'total cost', 'cost rm'],
  status: ['order status', 'order substatus', 'payment status', 'status', 'keadaan', 'state'],
};

function normalizeText(val: string): string {
  return val
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^\w\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchTargetTab(
  availableTitles: string[],
  spec: TargetTabSpec
): string | null {
  const normalizedAvailable = availableTitles.map((t) => ({
    raw: t,
    norm: normalizeText(t),
  }));

  // Pass 1: exact normalized match against expected name or aliases
  for (const alias of spec.aliases) {
    const aliasNorm = normalizeText(alias);
    const exact = normalizedAvailable.find((item) => item.norm === aliasNorm);
    if (exact) return exact.raw;
  }

  // Pass 2: includes match
  for (const alias of spec.aliases) {
    const aliasNorm = normalizeText(alias);
    const partial = normalizedAvailable.find(
      (item) => item.norm.includes(aliasNorm) || aliasNorm.includes(item.norm)
    );
    if (partial) return partial.raw;
  }

  return null;
}

export function detectHeaderRowIndex(rows: string[][]): number {
  const scanLimit = Math.min(rows.length, 25);
  let bestIdx = 0;
  let bestScore = -1;

  const allKeywords = new Set<string>([
    ...SHEET_FIELD_SYNONYMS.date,
    ...SHEET_FIELD_SYNONYMS.revenue,
    ...SHEET_FIELD_SYNONYMS.product,
    ...SHEET_FIELD_SYNONYMS.qty,
    ...SHEET_FIELD_SYNONYMS.salesperson,
    ...SHEET_FIELD_SYNONYMS.status,
    ...SHEET_FIELD_SYNONYMS.customer,
  ]);

  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r] ?? [];
    let score = 0;
    for (const cell of row) {
      const norm = normalizeText(String(cell ?? ''));
      if (!norm) continue;
      if (allKeywords.has(norm)) {
        score += 3;
      } else {
        for (const kw of allKeywords) {
          if (kw.length >= 4 && norm.includes(kw)) {
            score += 1;
            break;
          }
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = r;
    }
  }

  return bestIdx;
}

const NON_REVENUE_HEADER_TOKENS = [
  'qty',
  'quantity',
  'kuantiti',
  'unit',
  'cost',
  'modal',
  'kos',
  'cogs',
  'margin',
  'discount',
  'diskaun',
  'pct',
  'percent',
  'rate',
  'order',
];

export function mapTabColumns(headers: string[]): ColumnMapping {
  const normalized = headers.map((h) => normalizeText(String(h ?? '')));
  const used = new Set<number>();
  const mapping: ColumnMapping = {};

  const order: CanonicalField[] = [
    'date',
    'revenue',
    'qty',
    'cost',
    'unitPrice',
    'product',
    'salesperson',
    'branch',
    'channel',
    'category',
    'customer',
    'vehicleModel',
    'status',
    'id',
  ];

  // Pass 1: Exact match across ALL fields first so exact columns like "Total Qty" or "Amount (RM)" aren't stolen
  for (const field of order) {
    for (const syn of SHEET_FIELD_SYNONYMS[field]) {
      const idx = normalized.findIndex((h, i) => !used.has(i) && h === syn);
      if (idx !== -1) {
        mapping[field] = idx;
        used.add(idx);
        break;
      }
    }
  }

  // Pass 2: Phrase containment match
  for (const field of order) {
    if (mapping[field] !== undefined) continue;
    for (const syn of SHEET_FIELD_SYNONYMS[field]) {
      if (syn.length < 3) continue;
      const idx = normalized.findIndex((h, i) => {
        if (used.has(i) || !h.includes(syn)) return false;
        if (
          field === 'revenue' &&
          syn === 'total' &&
          NON_REVENUE_HEADER_TOKENS.some((tok) => h.includes(tok))
        ) {
          return false;
        }
        return true;
      });
      if (idx !== -1) {
        mapping[field] = idx;
        used.add(idx);
        break;
      }
    }
  }

  return mapping;
}

export function parseTabRowsToRecords(
  rawRows: string[][],
  spec: TargetTabSpec,
  matchedTitle: string
): { records: SaleRecord[]; summary: TabIngestionSummary; hasCostData: boolean } {
  if (!rawRows || rawRows.length < 2) {
    return {
      records: [],
      hasCostData: false,
      summary: {
        specId: spec.id,
        expectedName: spec.expectedName,
        matchedSheetTitle: matchedTitle,
        found: true,
        rawRowCount: rawRows?.length ?? 0,
        recordCount: 0,
        totalRevenue: 0,
        nonSalesRevenue: 0,
        nonSalesCount: 0,
        minDate: null,
        maxDate: null,
      },
    };
  }

  const headerIdx = detectHeaderRowIndex(rawRows);
  const headers = (rawRows[headerIdx] ?? []).map((h, i) => String(h ?? '').trim() || `Column ${i + 1}`);
  const mapping = mapTabColumns(headers);
  const dataRows = rawRows.slice(headerIdx + 1);

  const descriptorColIndices = headers
    .map((h, i) => ({ h: normalizeText(h), i }))
    .filter(({ h }) =>
      /\b(type|jenis|kategori|category|division|segmen|segment|remark|remarks|note|notes|catatan|status|sub)\b/.test(h)
    )
    .map(({ i }) => i);

  const records: SaleRecord[] = [];
  let hasCostData = false;
  let totalRevenue = 0;
  let nonSalesRevenue = 0;
  let nonSalesCount = 0;
  let minDate: string | null = null;
  let maxDate: string | null = null;

  const getCell = (row: string[], field: CanonicalField): string => {
    const idx = mapping[field];
    if (idx === undefined || idx === null || idx < 0 || idx >= row.length) return '';
    return String(row[idx] ?? '').trim();
  };

  dataRows.forEach((row, index) => {
    if (!row || row.every((c) => !String(c ?? '').trim())) return;

    const earlyText = row
      .slice(0, 4)
      .map((c) => String(c ?? '').trim().toLowerCase())
      .filter(Boolean);
    if (
      earlyText.some(
        (txt) =>
          txt === 'total' ||
          txt === 'jumlah' ||
          txt === 'grand total' ||
          txt === 'subtotal' ||
          txt === 'overall total'
      )
    ) {
      return;
    }

    const rawDate = getCell(row, 'date');
    const rawProduct = getCell(row, 'product');
    const rawRevenue = getCell(row, 'revenue');
    const rawUnitPrice = getCell(row, 'unitPrice');
    const rawQty = getCell(row, 'qty');
    const rawCustomer = getCell(row, 'customer');

    const qtyParsed = rawQty ? parseCurrencyNumber(rawQty) : 1;
    const qty = qtyParsed > 0 ? qtyParsed : 1;
    const unitPriceParsed = rawUnitPrice ? parseCurrencyNumber(rawUnitPrice) : 0;
    let revenue = rawRevenue ? parseCurrencyNumber(rawRevenue) : 0;
    if (!rawRevenue && unitPriceParsed > 0) {
      revenue = unitPriceParsed * qty;
    }

    if (!rawDate && !rawProduct && revenue === 0 && !rawCustomer) return;
    if (revenue === 0 && !rawProduct) return;

    const date = normalizeSheetDate(rawDate, '');
    if (!date) return; // Require valid parseable date so custom date filtering is accurate

    const unitPrice = unitPriceParsed > 0 ? unitPriceParsed : qty > 0 ? revenue / qty : 0;
    const rawCost = getCell(row, 'cost');
    let cost: number | null = null;
    if (mapping.cost !== undefined && mapping.cost !== null && rawCost !== '') {
      cost = parseCurrencyNumber(rawCost);
      hasCostData = true;
    }

    const product = rawProduct || (rawCustomer ? `Order (${rawCustomer})` : `${spec.expectedName} Item`);
    const category = getCell(row, 'category') || spec.defaultCategory || inferCategoryFromProduct(product);
    const rawStatus = getCell(row, 'status');
    const status = normalizeOrderStatus(rawStatus);
    const channel = getCell(row, 'channel') || spec.defaultChannel;
    const branch = getCell(row, 'branch') || spec.defaultBranch;
    const salesperson = getCell(row, 'salesperson') || 'Team';

    const extraText = descriptorColIndices
      .map((i) => String(row[i] ?? '').trim())
      .filter(Boolean)
      .join(' | ');
    const nonSalesCategory = classifyNonSalesCategory({
      category,
      channel,
      product: rawProduct,
      status: rawStatus,
      extraText,
    });
    const isNonSales = nonSalesCategory !== null;
    const division = classifySalesDivision({ channel, category, branch });

    if (status !== 'Cancelled' && status !== 'Refunded') {
      if (isNonSales) {
        nonSalesRevenue += revenue;
        nonSalesCount += 1;
      } else {
        totalRevenue += revenue;
      }
    }
    if (!minDate || date < minDate) minDate = date;
    if (!maxDate || date > maxDate) maxDate = date;

    records.push({
      id: getCell(row, 'id') || `${spec.id.toUpperCase()}-${index + 1}`,
      date,
      branch,
      salesperson,
      channel,
      category,
      product,
      vehicleModel: getCell(row, 'vehicleModel') || undefined,
      customer: rawCustomer || undefined,
      qty,
      unitPrice,
      revenue,
      cost,
      status,
      isNonSales,
      nonSalesCategory: nonSalesCategory ?? undefined,
      division,
    });
  });

  return {
    records,
    hasCostData,
    summary: {
      specId: spec.id,
      expectedName: spec.expectedName,
      matchedSheetTitle: matchedTitle,
      found: true,
      rawRowCount: dataRows.length,
      recordCount: records.length,
      totalRevenue,
      nonSalesRevenue,
      nonSalesCount,
      minDate,
      maxDate,
    },
  };
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export function combineTabsPayload(
  spreadsheetTitle: string,
  tabValuesByTitle: Record<string, string[][]>
): MultiTabParseResult {
  const availableTitles = Object.keys(tabValuesByTitle);
  const allRecords: SaleRecord[] = [];
  let data1Records: SaleRecord[] = [];
  let data1Found = false;
  let dailyHQEntries: DailyHQEntry[] = [];
  let dailyHQFound = false;
  const tabSummaries: TabIngestionSummary[] = [];
  let hasCostData = false;

  for (const spec of TARGET_REPORT_TABS) {
    const matchedTitle = matchTargetTab(availableTitles, spec);
    if (!matchedTitle) {
      tabSummaries.push({
        specId: spec.id,
        expectedName: spec.expectedName,
        matchedSheetTitle: null,
        found: false,
        rawRowCount: 0,
        recordCount: 0,
        totalRevenue: 0,
        nonSalesRevenue: 0,
        nonSalesCount: 0,
        minDate: null,
        maxDate: null,
      });
      continue;
    }

    const rawRows = tabValuesByTitle[matchedTitle];
    const parsed = parseTabRowsToRecords(rawRows, spec, matchedTitle);
    allRecords.push(...parsed.records);
    if (spec.id === 'data_1') {
      data1Records = parsed.records;
      data1Found = true;
    }
    if (spec.id === 'daily_hq') {
      dailyHQEntries = parseDailyHQRows(rawRows);
      dailyHQFound = true;
    }
    if (parsed.hasCostData) hasCostData = true;
    tabSummaries.push(parsed.summary);
  }

  return {
    spreadsheetTitle,
    records: allRecords,
    data1Records,
    data1Found,
    dailyHQEntries,
    dailyHQFound,
    tabSummaries,
    hasCostData,
    syncedAt: new Date().toISOString(),
  };
}

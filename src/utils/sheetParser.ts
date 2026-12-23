import type {
  CanonicalField,
  ColumnMapping,
  NonSalesCategory,
  OrderStatus,
  ParsedSheetGrid,
  SaleRecord,
  SalesDivision,
} from '../types/sales';

const FIELD_SYNONYMS: Record<CanonicalField, string[]> = {
  id: ['invoice', 'invoice no', 'order id', 'no resit', 'resit', 'receipt', 'ref', 'ref no', 'transaction id', 'order no', 'no bil', 'id'],
  date: ['date', 'tarikh', 'order date', 'tarikh jualan', 'sale date', 'created at', 'transaction date', 'masa', 'bulan'],
  branch: ['branch', 'cawangan', 'outlet', 'lokasi', 'location', 'store', 'workshop', 'region'],
  salesperson: ['salesperson', 'sales rep', 'staff', 'agent', 'pic', 'nama staff', 'jurujual', 'advisor', 'seller', 'salesman', 'team'],
  channel: ['channel', 'platform', 'sumber', 'source', 'saluran', 'medium', 'marketplace'],
  category: ['category', 'kategori', 'jenis', 'type', 'product group', 'group'],
  product: ['product', 'item', 'sku', 'produk', 'barang', 'description', 'item name', 'nama produk', 'part'],
  vehicleModel: ['vehicle', 'car', 'kereta', 'model kereta', 'car model', 'vehicle model'],
  customer: ['customer', 'pelanggan', 'client', 'nama pelanggan', 'buyer', 'customer name'],
  qty: ['qty', 'quantity', 'kuantiti', 'unit', 'units', 'pcs', 'bil', 'jumlah unit'],
  unitPrice: ['unit price', 'harga seunit', 'price', 'harga', 'rate', 'selling price'],
  revenue: ['revenue', 'total sales', 'total', 'sales', 'amount', 'jualan', 'jumlah', 'subtotal', 'harga jual', 'net sales', 'total rm', 'rm'],
  cost: ['cost', 'cogs', 'modal', 'harga modal', 'kos', 'total cost', 'cost rm'],
  status: ['status', 'state', 'payment status', 'keadaan', 'order status'],
};

function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectDelimiter(text: string): string {
  const firstLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (firstLines.length === 0) return ',';

  const candidates = ['\t', ',', ';', '|'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = firstLines.map((line) => line.split(delim).length - 1);
    const minCount = Math.min(...counts);
    const avgCount = counts.reduce((sum, n) => sum + n, 0) / counts.length;
    if (minCount > 0 && avgCount > bestScore) {
      bestScore = avgCount;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

export function parseDelimitedText(text: string, sourceName = 'Pasted Sheet'): ParsedSheetGrid {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { headers: [], rows: [], sourceName };
  }

  const delimiter = detectDelimiter(cleaned);
  const parsedRows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
      continue;
    }

    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && next === '\n') {
        i++;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        parsedRows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += ch;
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell !== '')) {
    parsedRows.push(currentRow);
  }

  if (parsedRows.length === 0) {
    return { headers: [], rows: [], sourceName };
  }

  const headers = parsedRows[0].map((h, idx) => h || `Column ${idx + 1}`);
  const width = headers.length;
  const rows = parsedRows.slice(1).map((row) => {
    const padded = row.slice(0, width);
    while (padded.length < width) padded.push('');
    return padded;
  });

  return { headers, rows, sourceName };
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map(normalizeHeader);
  const usedCols = new Set<number>();
  const mapping: ColumnMapping = {};

  const priorityOrder: CanonicalField[] = [
    'date',
    'revenue',
    'product',
    'qty',
    'unitPrice',
    'cost',
    'branch',
    'salesperson',
    'channel',
    'category',
    'status',
    'id',
    'vehicleModel',
    'customer',
  ];

  // Pass 1: exact matches
  for (const field of priorityOrder) {
    const synonyms = FIELD_SYNONYMS[field];
    const matchIndex = normalized.findIndex((h, idx) => !usedCols.has(idx) && synonyms.includes(h));
    if (matchIndex !== -1) {
      mapping[field] = matchIndex;
      usedCols.add(matchIndex);
    }
  }

  // Pass 2: partial phrase matches
  for (const field of priorityOrder) {
    if (mapping[field] !== undefined) continue;
    const synonyms = FIELD_SYNONYMS[field];
    const matchIndex = normalized.findIndex(
      (h, idx) => !usedCols.has(idx) && synonyms.some((syn) => syn.length >= 3 && h.includes(syn))
    );
    if (matchIndex !== -1) {
      mapping[field] = matchIndex;
      usedCols.add(matchIndex);
    }
  }

  return mapping;
}

export function parseCurrencyNumber(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (!raw) return 0;

  let str = String(raw).trim();
  if (!str) return 0;

  const isNegative = (str.startsWith('(') && str.endsWith(')')) || str.startsWith('-');
  str = str.replace(/[()]/g, '');
  str = str.replace(/^(RM|MYR|USD|\$)\s*/i, '');
  str = str.replace(/[^\d.,-]/g, '');
  if (!str || str === '-') return 0;

  // Handle European/Malay comma decimals like "1.250,50" vs standard "1,250.50"
  const lastComma = str.lastIndexOf(',');
  const lastDot = str.lastIndexOf('.');
  if (lastComma > lastDot && str.length - lastComma - 1 <= 2) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else {
    str = str.replace(/,/g, '');
  }

  const parsed = Number.parseFloat(str);
  if (!Number.isFinite(parsed)) return 0;
  return isNegative ? -Math.abs(parsed) : parsed;
}

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03', mac: '03',
  apr: '04', april: '04',
  may: '05', mei: '05',
  jun: '06', june: '06',
  jul: '07', july: '07', julai: '07',
  aug: '08', august: '08', ogos: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10', okt: '10', oktober: '10',
  nov: '11', november: '11',
  dec: '12', december: '12', dis: '12', disember: '12',
};

export function normalizeSheetDate(raw: string | number | undefined | null, fallbackDate = '2026-12-01'): string {
  if (raw === undefined || raw === null || raw === '') return fallbackDate;

  // Excel serial number (e.g., 46000)
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const dt = new Date(excelEpoch + Math.round(raw) * 86400000);
    return dt.toISOString().slice(0, 10);
  }

  const str = String(raw).trim();
  if (!str) return fallbackDate;

  // Numeric Excel serial passed as string
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    if (serial > 20000 && serial < 80000) {
      const excelEpoch = Date.UTC(1899, 11, 30);
      const dt = new Date(excelEpoch + serial * 86400000);
      return dt.toISOString().slice(0, 10);
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD (with optional timestamp)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY (Malaysian standard day-first unless middle > 12)
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    let first = Number(dmyMatch[1]);
    let second = Number(dmyMatch[2]);
    let year = dmyMatch[3];
    if (year.length === 2) year = `20${year}`;

    // If second > 12, it was MM/DD/YYYY
    if (second > 12 && first <= 12) {
      [first, second] = [second, first];
    }
    const day = Math.min(Math.max(first, 1), 31);
    const month = Math.min(Math.max(second, 1), 12);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. 14 Dec 2026)
  const namedMatch = str.match(/^(\d{1,2})[\s-]+([A-Za-z]+)[\s,-]+(\d{2,4})/);
  if (namedMatch) {
    const day = String(Math.min(Math.max(Number(namedMatch[1]), 1), 31)).padStart(2, '0');
    const monthKey = namedMatch[2].toLowerCase();
    const month = MONTH_MAP[monthKey];
    let year = namedMatch[3];
    if (year.length === 2) year = `20${year}`;
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  // MMM DD, YYYY or MMM DD YYYY (e.g. Dec 16, 2026)
  const monthFirstMatch = str.match(/^([A-Za-z]+)[\s-]+(\d{1,2})[\s,]+(\d{2,4})$/);
  if (monthFirstMatch) {
    const monthKey = monthFirstMatch[1].toLowerCase();
    const month = MONTH_MAP[monthKey];
    const day = String(Math.min(Math.max(Number(monthFirstMatch[2]), 1), 31)).padStart(2, '0');
    let year = monthFirstMatch[3];
    if (year.length === 2) year = `20${year}`;
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  // Native Date fallback — require explicit day + year components (avoid bare "December 2026" or "2026")
  const hasExplicitDayAndYear = /\b\d{1,2}\b.*\b\d{4}\b|\b\d{4}\b.*\b\d{1,2}\b/.test(str);
  if (hasExplicitDayAndYear) {
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, '0');
      const day = String(parsed.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  }

  return fallbackDate;
}

export function normalizeOrderStatus(raw: string | undefined | null): OrderStatus {
  const val = (raw || '').toLowerCase().trim();
  if (!val) return 'Completed';
  if (val.includes('cancel') || val.includes('batal') || val.includes('void')) return 'Cancelled';
  if (val.includes('refund') || val.includes('return') || val.includes('pulang')) return 'Refunded';
  if (
    val.includes('pending') ||
    val.includes('process') ||
    val.includes('hold') ||
    val.includes('deposit') ||
    val.includes('belum') ||
    val.includes('unpaid')
  ) {
    return 'Pending';
  }
  return 'Completed';
}

export function inferCategoryFromProduct(productName: string): string {
  const p = productName.toLowerCase();
  if (p.includes('adjustable') || p.includes('coilover') || p.includes('kit')) return 'Suspension Kit';
  if (p.includes('spring') || p.includes('coil')) return 'Coil Spring';
  if (p.includes('mount') || p.includes('bush') || p.includes('link') || p.includes('arm')) return 'Mounting & Bushings';
  if (p.includes('align') || p.includes('install') || p.includes('pasang') || p.includes('service')) return 'Workshop Service';
  if (p.includes('absorber') || p.includes('shock') || p.includes('kyb') || p.includes('proride') || p.includes('monroe') || p.includes('sachs')) {
    return 'Absorber';
  }
  return 'Suspension Parts';
}

export interface MaterializeResult {
  records: SaleRecord[];
  hasCostData: boolean;
  skippedRows: number;
}

export function materializeSheetRecords(
  grid: ParsedSheetGrid,
  mapping: ColumnMapping
): MaterializeResult {
  const records: SaleRecord[] = [];
  let hasCostData = false;
  let skippedRows = 0;

  const getCell = (row: string[], field: CanonicalField): string => {
    const idx = mapping[field];
    if (idx === undefined || idx === null || idx < 0 || idx >= row.length) return '';
    return (row[idx] ?? '').trim();
  };

  grid.rows.forEach((row, index) => {
    if (row.every((cell) => cell === '')) {
      skippedRows++;
      return;
    }

    const rawProduct = getCell(row, 'product');
    const rawRevenue = getCell(row, 'revenue');
    const rawUnitPrice = getCell(row, 'unitPrice');
    const rawQty = getCell(row, 'qty');

    const qtyParsed = rawQty ? parseCurrencyNumber(rawQty) : 1;
    const qty = qtyParsed > 0 ? qtyParsed : 1;

    const unitPriceParsed = rawUnitPrice ? parseCurrencyNumber(rawUnitPrice) : 0;
    let revenue = rawRevenue ? parseCurrencyNumber(rawRevenue) : 0;

    if (!rawRevenue && unitPriceParsed > 0) {
      revenue = unitPriceParsed * qty;
    }

    const unitPrice = unitPriceParsed > 0 ? unitPriceParsed : revenue > 0 && qty > 0 ? revenue / qty : 0;

    // Skip summary/total rows commonly placed at bottom of sheets
    const firstNonEmpty = row.find((c) => c !== '')?.toLowerCase() || '';
    if (
      (firstNonEmpty === 'total' || firstNonEmpty === 'jumlah' || firstNonEmpty === 'grand total') &&
      !rawProduct
    ) {
      skippedRows++;
      return;
    }

    // Require at least a product or positive revenue to count as a transaction row
    if (!rawProduct && revenue === 0) {
      skippedRows++;
      return;
    }

    const rawCost = getCell(row, 'cost');
    let cost: number | null = null;
    if (mapping.cost !== undefined && mapping.cost !== null && rawCost !== '') {
      cost = parseCurrencyNumber(rawCost);
      hasCostData = true;
    }

    const product = rawProduct || 'General Absorber Item';
    const rawCategory = getCell(row, 'category');
    const category = rawCategory || inferCategoryFromProduct(product);
    const channel = getCell(row, 'channel') || 'Walk-In Workshop';
    const branch = getCell(row, 'branch') || 'Main HQ';
    const rawStatus = getCell(row, 'status');

    const textCombined = [rawCategory, channel, rawProduct, rawStatus].filter(Boolean).join(' | ');
    let nonSalesCategory: NonSalesCategory | undefined;
    if (/\b(claim\s*[&/+-]?\s*warranty|warranty\s*claim|claim|warranty|waranti|tuntutan|defective)\b/i.test(textCombined)) {
      nonSalesCategory = 'Claim & Warranty';
    } else if (/\b(marketing|pemasaran|iklan|promosi|sponsorship|sponsor|free\s*gift|foc|sample)\b/i.test(textCombined)) {
      nonSalesCategory = 'Marketing';
    } else if (/\bprs\b/i.test(textCombined)) {
      nonSalesCategory = 'PRS';
    }

    const divSource = `${channel} ${category} ${branch}`.toLowerCase();
    let division: SalesDivision = 'Sales Dealer (B2B)';
    if (/\b(online|e[-\s]?commerce|ecommerce|shopee|tiktok|tikttok|lazada|website|marketplace|proxist)\b/i.test(divSource)) {
      division = 'Sales Online (B2C)';
    } else if (/\b(offline|workshop|retail|walk[-\s]?in|bengkel)\b/i.test(divSource)) {
      division = 'Sales Offline (B2C)';
    }

    const record: SaleRecord = {
      id: getCell(row, 'id') || `MA-${String(index + 1).padStart(4, '0')}`,
      date: normalizeSheetDate(getCell(row, 'date')),
      branch,
      salesperson: getCell(row, 'salesperson') || 'Unassigned',
      channel,
      category,
      product,
      vehicleModel: getCell(row, 'vehicleModel') || undefined,
      customer: getCell(row, 'customer') || undefined,
      qty,
      unitPrice,
      revenue,
      cost,
      status: normalizeOrderStatus(rawStatus),
      isNonSales: Boolean(nonSalesCategory),
      nonSalesCategory,
      division,
    };

    records.push(record);
  });

  return { records, hasCostData, skippedRows };
}

export function recordsToCsv(records: SaleRecord[]): string {
  const headers = [
    'Invoice ID',
    'Date',
    'Branch',
    'Salesperson',
    'Channel',
    'Category',
    'Product',
    'Vehicle Model',
    'Customer',
    'Qty',
    'Unit Price (RM)',
    'Total Sales (RM)',
    'Cost (RM)',
    'Status',
  ];

  const escapeCsv = (val: string | number | undefined | null): string => {
    const s = val === undefined || val === null ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [headers.join(',')];
  for (const r of records) {
    lines.push(
      [
        r.id,
        r.date,
        r.branch,
        r.salesperson,
        r.channel,
        r.category,
        r.product,
        r.vehicleModel ?? '',
        r.customer ?? '',
        r.qty,
        r.unitPrice.toFixed(2),
        r.revenue.toFixed(2),
        r.cost !== null ? r.cost.toFixed(2) : '',
        r.status,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  return lines.join('\n');
}

import type { DashboardFilters } from '../types/sales';
import type { DailyHQEntry, MasterSalesReport, NamedCountRow } from '../types/masterReport';
import { normalizeSheetDate, parseCurrencyNumber } from './sheetParser';

type DailyHQField =
  | 'id'
  | 'date'
  | 'customerName'
  | 'visitType'
  | 'leadType'
  | 'leadPlatform'
  | 'state'
  | 'serviceType'
  | 'workshopBay'
  | 'staffAppointment'
  | 'staffWorkshop'
  | 'carBrand'
  | 'carModel'
  | 'productPurchase'
  | 'paymentType'
  | 'vehicleQty'
  | 'duration'
  | 'startTime'
  | 'endTime'
  | 'labourCost'
  | 'salesAmount';

const DAILY_HQ_SYNONYMS: Record<DailyHQField, string[]> = {
  id: ['id', 'no resit', 'receipt', 'resit', 'invoice', 'no invois', 'doc no', 'ref'],
  date: ['tarikh', 'date', 'visit date', 'tarikh lawatan', 'created time', 'timestamp', 'sale date'],
  customerName: ['customer name', 'nama pelanggan', 'customer', 'pelanggan', 'nama', 'client', 'name'],
  visitType: [
    'visit type',
    'appointment walk in',
    'appointment / walk in',
    'booking type',
    'jenis lawatan',
    'type of visit',
    'customer type',
    'appointment',
    'walk in',
  ],
  leadType: [
    'type of lead',
    'lead type',
    'jenis lead',
    'lead status',
    'status lead',
    'prospect customer',
    'prospect / customer',
    'prospect',
  ],
  leadPlatform: [
    'platform leads',
    'lead platform',
    'lead source',
    'sumber lead',
    'marketing source',
    'platform',
    'source',
    'sumber',
    'ads source',
  ],
  state: ['lead reach area', 'state', 'negeri', 'area', 'kawasan', 'lokasi', 'location'],
  serviceType: ['service type', 'jenis servis', 'type of service', 'service'],
  workshopBay: ['workshop bay', 'bay bengkel', 'workshop performance', 'bay'],
  staffAppointment: [
    'staff appointment representative',
    'staff appointment',
    'appointment rep',
    'salesperson',
    'sales rep',
    'nama staff',
    'sa name',
    'sa',
    'advisor',
    'pic',
  ],
  staffWorkshop: [
    'staff workshop',
    'mechanic',
    'technician',
    'installer',
    'mekanik',
    'foreman',
    'staf bengkel',
    'service staff',
  ],
  carBrand: ['car brand', 'brand kereta', 'jenama kereta', 'brand', 'jenama', 'car make', 'make'],
  carModel: ['car model', 'model kereta', 'vehicle model', 'model', 'vehicle', 'kereta'],
  productPurchase: [
    'product purchase',
    'produk dibeli',
    'product name',
    'product',
    'produk',
    'item',
    'barang',
  ],
  paymentType: ['payment type', 'payment method', 'kaedah pembayaran', 'cara bayar', 'payment', 'pembayaran'],
  vehicleQty: ['vehicle qty', 'car qty', 'bil kereta', 'kuantiti kereta', 'qty', 'kuantiti', 'quantity'],
  duration: [
    'install time',
    'installation time',
    'total hours',
    'duration',
    'masa pemasangan',
    'tempoh',
    'time taken',
  ],
  startTime: ['start time', 'time in', 'masa masuk', 'masa mula', 'check in'],
  endTime: ['end time', 'time out', 'masa keluar', 'masa tamat', 'check out'],
  labourCost: [
    'labour cost',
    'labor cost',
    'service charge',
    'service charges',
    'caj servis',
    'kos buruh',
    'upah',
    'labour',
  ],
  salesAmount: [
    'total sales',
    'total spend',
    'sales rm',
    'total rm',
    'amount rm',
    'jumlah rm',
    'jumlah jualan',
    'amount',
    'sales',
    'jumlah',
    'total',
    'revenue',
  ],
};

function normHeader(val: string): string {
  return String(val ?? '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectDailyHQHeaderRow(rows: string[][]): number {
  const limit = Math.min(rows.length, 25);
  let bestIdx = 0;
  let bestScore = -1;

  const keywords = new Set<string>(Object.values(DAILY_HQ_SYNONYMS).flat());

  for (let r = 0; r < limit; r++) {
    const row = rows[r] ?? [];
    let score = 0;
    for (const cell of row) {
      const n = normHeader(cell);
      if (!n) continue;
      if (keywords.has(n)) {
        score += 3;
      } else {
        for (const kw of keywords) {
          if (kw.length >= 4 && n.includes(kw)) {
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

export function mapDailyHQColumns(headers: string[]): Partial<Record<DailyHQField, number>> {
  const normalized = headers.map((h) => normHeader(h));
  const used = new Set<number>();
  const mapping: Partial<Record<DailyHQField, number>> = {};

  const fieldOrder: DailyHQField[] = [
    'date',
    'labourCost',
    'salesAmount',
    'visitType',
    'leadType',
    'leadPlatform',
    'state',
    'serviceType',
    'workshopBay',
    'staffAppointment',
    'staffWorkshop',
    'carBrand',
    'carModel',
    'productPurchase',
    'paymentType',
    'vehicleQty',
    'duration',
    'startTime',
    'endTime',
    'customerName',
    'id',
  ];

  // Pass 1: Exact match
  for (const field of fieldOrder) {
    for (const syn of DAILY_HQ_SYNONYMS[field]) {
      const idx = normalized.findIndex((h, i) => !used.has(i) && h === syn);
      if (idx !== -1) {
        mapping[field] = idx;
        used.add(idx);
        break;
      }
    }
  }

  // Pass 2: Phrase containment
  for (const field of fieldOrder) {
    if (mapping[field] !== undefined) continue;
    for (const syn of DAILY_HQ_SYNONYMS[field]) {
      if (syn.length < 3) continue;
      const idx = normalized.findIndex((h, i) => {
        if (used.has(i) || !h.includes(syn)) return false;
        if (
          field === 'salesAmount' &&
          (h.includes('qty') || h.includes('hour') || h.includes('labour') || h.includes('labor'))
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

export function isDailyHQSheet(headers: string[], sheetNameHint = ''): boolean {
  if (/daily.*sales.*report.*hq|daily.*hq/i.test(sheetNameHint)) return true;
  const mapping = mapDailyHQColumns(headers);
  const workshopSignals = [
    mapping.workshopBay,
    mapping.serviceType,
    mapping.staffWorkshop,
    mapping.staffAppointment,
    mapping.leadPlatform,
    mapping.leadType,
    mapping.carModel,
    mapping.carBrand,
    mapping.visitType,
    mapping.labourCost,
  ].filter((idx) => idx !== undefined).length;
  return workshopSignals >= 3;
}

export function parseDurationMinutes(raw: string): number {
  const s = String(raw ?? '').trim();
  if (!s) return 0;

  // HH:MM:SS or HH:MM
  const hms = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
  if (hms) {
    const h = Number(hms[1]);
    const m = Number(hms[2]);
    const sec = Number(hms[3] ?? 0);
    return h * 60 + m + sec / 60;
  }

  // "1h 30m", "2 hrs 15 min", "45 mins", "90m"
  let totalMin = 0;
  let matchedUnit = false;
  const hrMatch = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|jam)\b/i.exec(s);
  if (hrMatch) {
    totalMin += Number(hrMatch[1]) * 60;
    matchedUnit = true;
  }
  const minMatch = /(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes|minit)\b/i.exec(s);
  if (minMatch) {
    totalMin += Number(minMatch[1]);
    matchedUnit = true;
  }
  if (matchedUnit) return totalMin;

  const num = Number(s);
  if (Number.isFinite(num) && num > 0 && num < 1000) {
    return num;
  }
  return 0;
}

function parseTimeOfDayMinutes(raw: string): number | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const mer = m[3]?.toLowerCase();
  if (mer === 'pm' && h < 12) h += 12;
  if (mer === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function formatMinutesAsHMS(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return '0:00:00';
  const totalSec = Math.round(totalMinutes * 60);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeVisitType(raw: string): DailyHQEntry['visitType'] {
  const v = raw.trim().toLowerCase();
  if (!v) return 'Other';
  if (/appoint|appt|book|temujanji|tempah/i.test(v)) return 'Appointment';
  if (/walk[\s-]*in|terus|datang/i.test(v)) return 'Walk-In';
  return 'Other';
}

function normalizeLeadPlatform(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  const low = v.toLowerCase();
  if (/tik\s*tok|\btt\b/i.test(low)) return 'Tiktok';
  if (/\b(meta|fb|facebook|ig|instagram|threads)\b/i.test(low)) return 'Meta';
  if (/\b(youtube|yt)\b/i.test(low)) return 'YouTube';
  if (/\b(google|gmb|maps|search)\b/i.test(low)) return 'Google';
  if (/billboard/i.test(low)) return 'Billboard';
  if (/event|expo|autoshow|roadshow/i.test(low)) return 'Event';
  if (/refer|referral|rekomen|kawan|friend/i.test(low)) return 'Referral';
  return v;
}

function normalizeStateName(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  const low = v.toLowerCase();
  if (/\b(kl|kuala lumpur|w\.?p\.?\s*kuala lumpur)\b/i.test(low)) return 'Kuala Lumpur';
  if (/putrajaya/i.test(low)) return 'WP Putrajaya';
  if (/\b(n9|n\.?\s*sembilan|negeri sembilan|seremban|senawang)\b/i.test(low)) return 'Negeri Sembilan';
  if (/\b(penang|pulau pinang)\b/i.test(low)) return 'Penang';
  if (/melaka|malacca/i.test(low)) return 'Melaka';
  if (/selangor|shah alam|kajang|bangi|subang|puchong|sunway|klang|cyberjaya|semenyih|seri kembangan|alam impian/i.test(low)) return 'Selangor';
  if (/johor|\bjb\b/i.test(low)) return 'Johor';
  if (/perak|ipoh/i.test(low)) return 'Perak';
  if (/kedah|sungai petani|alor setar/i.test(low)) return 'Kedah';
  if (/perlis/i.test(low)) return 'Perlis';
  if (/kelantan|kota bharu|tanah merah/i.test(low)) return 'Kelantan';
  if (/terengganu/i.test(low)) return 'Terengganu';
  if (/pahang|kuantan/i.test(low)) return 'Pahang';
  if (/sabah/i.test(low)) return 'Sabah';
  if (/sarawak/i.test(low)) return 'Sarawak';
  return v;
}

export function parseDailyHQRows(rawRows: string[][]): DailyHQEntry[] {
  if (!rawRows || rawRows.length < 2) return [];

  const headerIdx = detectDailyHQHeaderRow(rawRows);
  const headers = (rawRows[headerIdx] ?? []).map((h, i) => String(h ?? '').trim() || `Column ${i + 1}`);
  const mapping = mapDailyHQColumns(headers);
  const dataRows = rawRows.slice(headerIdx + 1);

  const hasDateColumn = mapping.date !== undefined;

  const getVal = (row: string[], field: DailyHQField): string => {
    const idx = mapping[field];
    if (idx === undefined || idx < 0 || idx >= row.length) return '';
    return String(row[idx] ?? '').trim();
  };

  const entries: DailyHQEntry[] = [];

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

    const rawDate = getVal(row, 'date');
    const date = normalizeSheetDate(rawDate, '');
    if (hasDateColumn && !date) {
      return;
    }

    const customerName = getVal(row, 'customerName');
    const rawVisit = getVal(row, 'visitType');
    const leadType = getVal(row, 'leadType');
    const leadPlatform = normalizeLeadPlatform(getVal(row, 'leadPlatform'));
    const state = normalizeStateName(getVal(row, 'state'));
    const serviceType = getVal(row, 'serviceType');
    const workshopBay = getVal(row, 'workshopBay');
    const staffAppointment = getVal(row, 'staffAppointment');
    const staffWorkshop = getVal(row, 'staffWorkshop');
    const rawBrand = getVal(row, 'carBrand');
    const carModel = getVal(row, 'carModel');
    const productPurchase = getVal(row, 'productPurchase');
    const paymentType = getVal(row, 'paymentType');
    const labourCost = parseCurrencyNumber(getVal(row, 'labourCost'));
    const salesAmount = parseCurrencyNumber(getVal(row, 'salesAmount'));
    const qtyRaw = getVal(row, 'vehicleQty');
    const parsedQty = qtyRaw ? parseCurrencyNumber(qtyRaw) : 0;

    let durationMinutes = parseDurationMinutes(getVal(row, 'duration'));
    if (durationMinutes === 0) {
      const startMin = parseTimeOfDayMinutes(getVal(row, 'startTime'));
      const endMin = parseTimeOfDayMinutes(getVal(row, 'endTime'));
      if (startMin !== null && endMin !== null && endMin > startMin) {
        durationMinutes = endMin - startMin;
      }
    }

    const hasMeaningfulContent = Boolean(
      customerName ||
        rawVisit ||
        leadType ||
        leadPlatform ||
        serviceType ||
        workshopBay ||
        carModel ||
        rawBrand ||
        productPurchase ||
        salesAmount > 0 ||
        labourCost > 0
    );
    if (!hasMeaningfulContent) return;

    // Infer car brand from car model prefix if carBrand is blank
    let carBrand = rawBrand;
    if (!carBrand && carModel) {
      const brandMatch = /^(proton|perodua|toyota|honda|nissan|hyundai|kia|mitsubishi|naza|mazda|bmw|volkswagen|mercedes|suzuki|isuzu|ford|chery|byd)\b/i.exec(
        carModel
      );
      if (brandMatch) {
        carBrand = brandMatch[1].toUpperCase() === 'BMW'
          ? 'BMW'
          : brandMatch[1].charAt(0).toUpperCase() + brandMatch[1].slice(1).toLowerCase();
      }
    }

    const visitType = normalizeVisitType(rawVisit || serviceType);
    const vehicleQty = parsedQty > 0 ? parsedQty : visitType !== 'Other' || serviceType || carModel || salesAmount > 0 ? 1 : 0;

    entries.push({
      id: getVal(row, 'id') || `HQ-${index + 1}`,
      date: date || '',
      customerName: customerName || undefined,
      visitType,
      leadType,
      leadPlatform,
      state,
      serviceType,
      workshopBay,
      staffAppointment,
      staffWorkshop,
      carBrand,
      carModel,
      productPurchase,
      paymentType,
      vehicleQty,
      durationMinutes,
      labourCost,
      salesAmount,
    });
  });

  return entries;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function resolveDailyHQDateBounds(
  entries: DailyHQEntry[],
  filters?: Pick<DashboardFilters, 'datePreset' | 'startDate' | 'endDate'>
): { start: string | null; end: string | null } {
  if (!filters || filters.datePreset === 'all') return { start: null, end: null };
  if (filters.datePreset === 'custom') {
    return {
      start: filters.startDate || null,
      end: filters.endDate || null,
    };
  }

  const dated = entries.map((e) => e.date).filter(Boolean).sort();
  const latest = dated.length > 0 ? dated[dated.length - 1] : '2026-12-17';
  const [yr, mo] = latest.split('-').map(Number);

  if (filters.datePreset === 'this_month') {
    return { start: `${yr}-${String(mo).padStart(2, '0')}-01`, end: latest };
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

function tokenKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveCanonicalBucket(
  rawValue: string,
  templateRows: NamedCountRow[],
  aliases?: Record<string, string>
): string {
  const clean = rawValue.trim();
  if (!clean) return '';

  const key = tokenKey(clean);
  if (aliases && aliases[key]) {
    const aliasTarget = tokenKey(aliases[key]);
    const matchAlias = templateRows.find((r) => tokenKey(r.name) === aliasTarget);
    if (matchAlias) return matchAlias.name;
    return aliases[key];
  }

  // Exact normalized match
  const exact = templateRows.find((r) => tokenKey(r.name) === key);
  if (exact) return exact.name;

  // Prefix/token containment (e.g. "Ikram Hishamuddin" -> "Ikram Hishamuddin B2C", "KYB RS" -> "KYB RS - Shock Absorber")
  const tokens = key.split(' ').filter((t) => t.length >= 2);
  if (tokens.length > 0) {
    const fuzzy = templateRows.find((r) => {
      const target = tokenKey(r.name);
      return tokens.every((tok) => target.includes(tok));
    });
    if (fuzzy) return fuzzy.name;
  }

  return clean;
}

function buildAggregatedRows(
  templateRows: NamedCountRow[],
  values: { raw: string; delta: number }[],
  aliases?: Record<string, string>
): NamedCountRow[] {
  const map = new Map<string, number>();
  for (const row of templateRows) {
    map.set(row.name, 0);
  }

  for (const item of values) {
    if (!item.raw.trim()) continue;
    const parts = item.raw.includes(',') || item.raw.includes(';')
      ? item.raw.split(/[;,]+/).map((p) => p.trim()).filter(Boolean)
      : [item.raw.trim()];

    for (const part of parts) {
      const canonical = resolveCanonicalBucket(part, templateRows, aliases);
      if (!canonical) continue;
      map.set(canonical, (map.get(canonical) ?? 0) + item.delta);
    }
  }

  return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
}

const PAYMENT_ALIASES: Record<string, string> = {
  qr: 'QR Payment',
  'qr pay': 'QR Payment',
  duitnow: 'QR Payment',
  transfer: 'Bank Transfer',
  'online transfer': 'Bank Transfer',
  ibg: 'Bank Transfer',
  card: 'Credit Card',
  'debit card': 'Credit Card',
  visa: 'Credit Card',
  mastercard: 'Credit Card',
  split: 'Split Payment',
  ewallet: 'E-Wallet',
  'e wallet': 'E-Wallet',
};

const PRODUCT_ALIASES: Record<string, string> = {
  'kyb rs': 'KYB RS - Shock Absorber',
  ksw: 'KSW - Shock Absorber',
  greber: 'Greber - Shock Absorber',
};

const SERVICE_ALIASES: Record<string, string> = {
  install: 'Installation',
  pemasangan: 'Installation',
  diagnose: 'Diagnosis',
  check: 'Diagnosis',
  checking: 'Diagnosis',
  warranty: 'Claim',
  'claim warranty': 'Claim',
};

export interface DailyHQAggregationResult {
  workshopAndLeads: MasterSalesReport['workshopAndLeads'];
  filteredEntries: DailyHQEntry[];
  totalSalesAmount: number;
  startDate: string | null;
  endDate: string | null;
}

export function aggregateDailyHQToWorkshopAndLeads(
  entries: DailyHQEntry[],
  template: MasterSalesReport['workshopAndLeads'],
  filters?: Pick<DashboardFilters, 'datePreset' | 'startDate' | 'endDate'>
): DailyHQAggregationResult {
  const { start, end } = resolveDailyHQDateBounds(entries, filters);

  const filteredEntries = entries.filter((e) => {
    if (e.date) {
      if (start && e.date < start) return false;
      if (end && e.date > end) return false;
    } else if (start || end) {
      return false;
    }
    return true;
  });

  // Identify actual workshop visits vs pure prospect-only leads
  const visitEntries = filteredEntries.filter(
    (e) =>
      e.visitType === 'Appointment' ||
      e.visitType === 'Walk-In' ||
      Boolean(e.workshopBay || e.serviceType || e.staffWorkshop) ||
      e.salesAmount > 0
  );

  const appointmentCount = visitEntries.filter((e) => e.visitType === 'Appointment').length;
  const walkInCount = visitEntries.filter((e) => e.visitType === 'Walk-In').length;
  const totalCustomerVisit = visitEntries.length;

  const labourCost = filteredEntries.reduce((s, e) => s + e.labourCost, 0);
  const totalSalesAmount = filteredEntries.reduce((s, e) => s + e.salesAmount, 0);
  const avgSpendHQ = totalCustomerVisit > 0 ? totalSalesAmount / totalCustomerVisit : 0;
  const totalVehicleQty = visitEntries.reduce((s, e) => s + (e.vehicleQty || 0), 0);

  const totalMinutes = visitEntries.reduce((s, e) => s + e.durationMinutes, 0);
  const timedCount = visitEntries.filter((e) => e.durationMinutes > 0).length;
  const totalHours = formatMinutesAsHMS(totalMinutes);
  const avgInstallTime = timedCount > 0 ? formatMinutesAsHMS(totalMinutes / timedCount) : '—';

  const serviceTypes = buildAggregatedRows(
    template.serviceTypes,
    filteredEntries.map((e) => ({ raw: e.serviceType, delta: 1 })),
    SERVICE_ALIASES
  );
  const workshopBays = buildAggregatedRows(
    template.workshopBays,
    filteredEntries.map((e) => ({ raw: e.workshopBay, delta: 1 }))
  );
  const labourByBay = buildAggregatedRows(
    template.labourByBay,
    filteredEntries.map((e) => ({ raw: e.workshopBay, delta: e.labourCost }))
  );
  const staffAppointment = buildAggregatedRows(
    template.staffAppointment,
    filteredEntries.map((e) => ({ raw: e.staffAppointment, delta: 1 }))
  );
  const staffWorkshop = buildAggregatedRows(
    template.staffWorkshop,
    filteredEntries.map((e) => ({
      raw: e.staffWorkshop,
      delta: e.labourCost > 0 ? e.labourCost : 0,
    }))
  );
  const carBrands = buildAggregatedRows(
    template.carBrands,
    filteredEntries.map((e) => ({ raw: e.carBrand, delta: 1 }))
  );
  const productPurchases = buildAggregatedRows(
    template.productPurchases,
    filteredEntries.map((e) => ({ raw: e.productPurchase, delta: 1 })),
    PRODUCT_ALIASES
  );
  const paymentTypes = buildAggregatedRows(
    template.paymentTypes,
    filteredEntries.map((e) => ({ raw: e.paymentType, delta: 1 })),
    PAYMENT_ALIASES
  );
  const carModels = buildAggregatedRows(
    template.carModels,
    filteredEntries.map((e) => ({ raw: e.carModel, delta: 1 }))
  );

  const leadPlatforms = buildAggregatedRows(
    template.leadPlatforms,
    filteredEntries.map((e) => ({ raw: e.leadPlatform, delta: 1 }))
  );
  const leadStates = buildAggregatedRows(
    template.leadStates,
    filteredEntries.map((e) => ({ raw: e.state, delta: 1 }))
  );

  const normalizedLeadTypeValues = filteredEntries.map((e) => {
    if (e.leadType.trim()) return { raw: e.leadType, delta: 1 };
    if (e.salesAmount > 0 || e.visitType === 'Appointment' || e.visitType === 'Walk-In') {
      return { raw: 'Customer', delta: 1 };
    }
    if (e.leadPlatform) return { raw: 'Prospect', delta: 1 };
    return { raw: '', delta: 0 };
  });
  const leadTypes = buildAggregatedRows(template.leadTypes, normalizedLeadTypeValues);

  const totalProspect = normalizedLeadTypeValues.filter((l) => /prospect|prospek/i.test(l.raw)).length;
  const totalCustomer = normalizedLeadTypeValues.filter((l) =>
    /customer|pelanggan|closed|converted/i.test(l.raw)
  ).length;
  const explicitLeads = normalizedLeadTypeValues.filter((l) => /^leads?$/i.test(l.raw.trim())).length;
  const totalLeads =
    explicitLeads > 0
      ? explicitLeads
      : filteredEntries.filter((e) => Boolean(e.leadPlatform || e.leadType)).length ||
        totalProspect + totalCustomer;

  const platformCount = (nameRe: RegExp) =>
    leadPlatforms
      .filter((p) => nameRe.test(p.name))
      .reduce((sum, p) => sum + p.value, 0);

  return {
    workshopAndLeads: {
      totalCustomerVisit,
      appointmentCount,
      walkInCount,
      totalHours,
      avgInstallTime,
      labourCost,
      avgSpendHQ,
      totalVehicleQty,
      serviceTypes,
      workshopBays,
      labourByBay,
      staffAppointment,
      staffWorkshop,
      carBrands,
      productPurchases,
      paymentTypes,
      carModels,
      leadTotals: {
        totalProspect,
        totalLeads,
        totalCustomer,
        tiktok: platformCount(/tiktok/i),
        meta: platformCount(/meta|facebook|\bfb\b|\big\b/i),
        youtube: platformCount(/youtube/i),
        google: platformCount(/google/i),
        billboard: platformCount(/billboard/i),
        event: platformCount(/event/i),
        referral: platformCount(/referral/i),
      },
      leadPlatforms,
      leadStates,
      leadTypes,
    },
    filteredEntries,
    totalSalesAmount,
    startDate: start,
    endDate: end,
  };
}

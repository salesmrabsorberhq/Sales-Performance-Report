import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  aggregateDailyHQToWorkshopAndLeads,
  detectDailyHQHeaderRow,
  isDailyHQSheet,
  parseDailyHQRows,
  parseDurationMinutes,
  formatMinutesAsHMS,
} from './dailyHQParser.ts';
import { combineTabsPayload } from './multiTabSheetsParser.ts';
import { parseMasterReportCsv } from './masterReportParser.ts';

const MASTER_CSV_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6'
);

const SAMPLE_HQ_ROWS: string[][] = [
  ['MR. ABSORBER HQ DAILY SALES & WORKSHOP REPORT'],
  [
    'Tarikh',
    'Customer Name',
    'Visit Type',
    'Type of Lead',
    'Platform Leads',
    'State',
    'Service Type',
    'Workshop Bay',
    'Staff Appointment Representative',
    'Staff Workshop',
    'Car Brand',
    'Car Model',
    'Product Purchase',
    'Payment Type',
    'Vehicle Qty',
    'Start Time',
    'End Time',
    'Labour Cost',
    'Total Sales',
  ],
  [
    '01/12/2026',
    'Ahmad Ali',
    'Appointment',
    'Customer',
    'TikTok',
    'KL',
    'Installation',
    'Bay 1',
    'Ikram Hishamuddin',
    'Hafiz',
    '',
    'Honda - Civic - FC',
    'Proexpert Absorber, Proexpert Sport Spring',
    'QR Pay',
    '1',
    '09:00',
    '10:30',
    '150',
    '1450',
  ],
  [
    '05/12/2026',
    'Siti Aminah',
    'Walk-In',
    'Customer',
    'FB',
    'Selangor',
    'Install',
    'Bay 2',
    'Aiman',
    'Faizal',
    'Perodua',
    'Myvi',
    'KYB RS',
    'Bank Transfer',
    '1',
    '11:00',
    '12:00',
    '120',
    '880',
  ],
  [
    '10/12/2026',
    'Nurul Huda',
    '',
    'Prospect',
    'IG',
    'Johor',
    '',
    '',
    'Ikram Hishamuddin',
    '',
    '',
    'Proton X50',
    '',
    '',
    '',
    '',
    '',
    '0',
    '0',
  ],
  [
    '14/12/2026',
    'Farid Kamil',
    'Appointment',
    'Customer',
    'Google',
    'N9',
    'Warranty Claim',
    'Bay 1',
    'Aiman',
    'Hafiz',
    'Toyota',
    'Hilux',
    'Greber',
    'Card',
    '2',
    '14:00',
    '15:00',
    '0',
    '0',
  ],
  ['Total', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '270', '2330'],
];

test('detects header row and parses Data Daily Sales Report HQ rows accurately', () => {
  const headerIdx = detectDailyHQHeaderRow(SAMPLE_HQ_ROWS);
  assert.equal(headerIdx, 1);
  assert.equal(isDailyHQSheet(SAMPLE_HQ_ROWS[headerIdx], 'Data Daily Sales Report HQ'), true);

  const entries = parseDailyHQRows(SAMPLE_HQ_ROWS);
  assert.equal(entries.length, 4);

  assert.equal(entries[0].date, '2026-12-01');
  assert.equal(entries[0].visitType, 'Appointment');
  assert.equal(entries[0].carBrand, 'Honda');
  assert.equal(entries[0].state, 'Kuala Lumpur');
  assert.equal(entries[0].leadPlatform, 'Tiktok');
  assert.equal(entries[0].durationMinutes, 90);
  assert.equal(entries[0].labourCost, 150);
  assert.equal(entries[0].salesAmount, 1450);

  assert.equal(entries[1].visitType, 'Walk-In');
  assert.equal(entries[1].leadPlatform, 'Meta');
  assert.equal(entries[1].durationMinutes, 60);

  // Keeps 0-RM prospect lead row
  assert.equal(entries[2].leadType, 'Prospect');
  assert.equal(entries[2].leadPlatform, 'Meta');
  assert.equal(entries[2].carBrand, 'Proton');

  // Normalizes N9 -> Negeri Sembilan
  assert.equal(entries[3].state, 'Negeri Sembilan');
  assert.equal(entries[3].vehicleQty, 2);
});

test('duration parsing and HMS formatting work across formats', () => {
  assert.equal(parseDurationMinutes('1h 30m'), 90);
  assert.equal(parseDurationMinutes('01:45:00'), 105);
  assert.equal(formatMinutesAsHMS(90), '1:30:00');
  assert.equal(formatMinutesAsHMS(0), '0:00:00');
});

test('aggregateDailyHQToWorkshopAndLeads populates KPIs, bays, staff, models, leads and supports date filtering', () => {
  const csv = fs.readFileSync(MASTER_CSV_PATH, 'utf8');
  const master = parseMasterReportCsv(csv, 'Master');
  const entries = parseDailyHQRows(SAMPLE_HQ_ROWS);

  const allAgg = aggregateDailyHQToWorkshopAndLeads(entries, master.workshopAndLeads, {
    datePreset: 'all',
    startDate: '',
    endDate: '',
  });

  const wk = allAgg.workshopAndLeads;
  assert.equal(wk.totalCustomerVisit, 3); // Prospect row with no bay/service/sales is not counted as workshop visit
  assert.equal(wk.appointmentCount, 2);
  assert.equal(wk.walkInCount, 1);
  assert.equal(wk.labourCost, 270);
  assert.equal(allAgg.totalSalesAmount, 2330);
  assert.equal(wk.totalVehicleQty, 4);
  assert.equal(wk.totalHours, '3:30:00');
  assert.equal(wk.avgInstallTime, '1:10:00');
  assert.equal(wk.leadTotals.tiktok, 1);
  assert.equal(wk.leadTotals.meta, 2);
  assert.equal(wk.leadTotals.google, 1);
  assert.equal(wk.leadTotals.totalProspect, 1);
  assert.equal(wk.leadTotals.totalCustomer, 3);

  const bay1Labour = wk.labourByBay.find((b) => b.name.toLowerCase().includes('bay 1'));
  assert.equal(bay1Labour?.value, 150);

  const hafiz = wk.staffWorkshop.find((s) => s.name.toLowerCase().includes('hafiz'));
  assert.equal(hafiz?.value, 150);

  const qr = wk.paymentTypes.find((p) => p.name.toLowerCase().includes('qr'));
  assert.equal(qr?.value, 1);

  const kybRs = wk.productPurchases.find((p) => p.name.includes('KYB RS'));
  assert.equal(kybRs?.value, 1);

  // Date filter: 2026-12-01 to 2026-12-05 should keep first 2 rows only
  const rangeAgg = aggregateDailyHQToWorkshopAndLeads(entries, master.workshopAndLeads, {
    datePreset: 'custom',
    startDate: '2026-12-01',
    endDate: '2026-12-05',
  });
  assert.equal(rangeAgg.filteredEntries.length, 2);
  assert.equal(rangeAgg.workshopAndLeads.totalCustomerVisit, 2);
  assert.equal(rangeAgg.workshopAndLeads.labourCost, 270);
  assert.equal(rangeAgg.workshopAndLeads.leadTotals.totalProspect, 0);
});

test('combineTabsPayload populates dailyHQEntries and dailyHQFound from Data Daily Sales Report HQ tab', () => {
  const result = combineTabsPayload('Mr. Absorber 2026', {
    'Data 1': [
      ['Date', 'Category', 'Product', 'Qty', 'Total RM', 'Division'],
      ['2026-12-01', 'Absorber', 'KYB RS', '2', '900', 'B2B'],
    ],
    'Data Daily Sales Report HQ': SAMPLE_HQ_ROWS,
  });

  assert.equal(result.data1Found, true);
  assert.equal(result.dailyHQFound, true);
  assert.equal(result.dailyHQEntries.length, 4);
});

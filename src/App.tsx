import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Menu,
  Package,
  Printer,
  ReceiptText,
  Settings,
  ShoppingBag,
  Target,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  DashboardFilters,
  DashboardTab,
  DatasetMeta,
  Language,
  SaleRecord,
  TargetConfig,
} from './types/sales';
import type { DailyHQEntry, MasterSalesReport } from './types/masterReport';
import type {
  StaffGmailMapping,
  StaffPermissionConfig,
  UserAppRole,
} from './types/staffAuth';
import {
  DEFAULT_TARGETS,
  SAMPLE_DATASET_META,
  SAMPLE_MR_ABSORBER_RECORDS,
} from './data/sampleMrAbsorberData';
import {
  computeSalesAnalytics,
  filterSaleRecords,
  reconcileData1WithDashboardSales,
  type DashboardTallyCheck,
  type RevenueInclusionMode,
} from './utils/salesAnalytics';
import { parseMasterReportCsv } from './utils/masterReportParser';
import { resolveMasterDateRange } from './utils/masterDateFilter';
import { recordsToCsv } from './utils/sheetParser';
import { getCopy } from './utils/i18n';
import {
  clearGoogleAccessToken,
  getGoogleAccessToken,
  initGoogleAuth,
  signInWithGoogleSheets,
  signInWithStaffGmail,
  signOutGoogle,
} from './utils/googleAuth';
import { testFirestoreConnection } from './utils/firebase';
import {
  deleteStaffDirectoryInFirestore,
  fetchStaffDashboardConfig,
  fetchStaffDirectoryFromFirestore,
  saveStaffDashboardConfig,
  upsertStaffDirectoryInFirestore,
} from './utils/staffFirestore';
import {
  DEFAULT_STAFF_PERMISSION_CONFIG,
  isHeadOfSalesEmail,
  resolveStaffTabAccess,
} from './utils/staffAnalytics';
import {
  fetchLiveSalesPerformanceSheet,
  GoogleSheetsAuthError,
} from './utils/googleSheetsApi';
import type { MultiTabParseResult } from './utils/multiTabSheetsParser';
import { DateRangeBar } from './components/DateRangeBar';
import type { AutoSyncInterval } from './components/GoogleSheetsSyncPanel';
import { MasterOverviewView } from './components/MasterOverviewView';
import { SalesTargetView } from './components/SalesTargetView';
import { SettingsView } from './components/SettingsView';
import { MasterB2BView } from './components/MasterB2BView';
import { MasterB2CView } from './components/MasterB2CView';
import { MasterWorkshopView } from './components/MasterWorkshopView';
import { OverviewView, type TrendGranularity } from './components/OverviewView';
import { ProductsView } from './components/ProductsView';
import { TransactionsView } from './components/TransactionsView';
import { SheetImporterView } from './components/SheetImporterView';

const MASTER_CSV_URL = '/assets/aistudio/Sales_Performance_Report_2026__Master__3a4eace6';

const STORAGE_KEYS = {
  masterReport: 'mr_absorber_master_report_v3',
  dailyHQ: 'mr_absorber_daily_hq_v1',
  dailyHQSource: 'mr_absorber_daily_hq_source_v1',
  records: 'mr_absorber_sales_records_v1',
  meta: 'mr_absorber_dataset_meta_v1',
  targets: 'mr_absorber_targets_v1',
  lang: 'mr_absorber_lang_v1',
  gsheetUrl: 'mr_absorber_gsheet_url_v1',
  gsheetAutoSync: 'mr_absorber_gsheet_autosync_v1',
  staffMappings: 'mr_absorber_staff_mappings_v1',
  permissionConfig: 'mr_absorber_permission_config_v1',
};

const INITIAL_FILTERS: DashboardFilters = {
  datePreset: 'all',
  startDate: '',
  endDate: '',
  branch: 'all',
  channel: 'all',
  category: 'all',
  salesperson: 'all',
  status: 'all',
  search: '',
};

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [masterReport, setMasterReport] = useState<MasterSalesReport | null>(() =>
    readStoredJson<MasterSalesReport | null>(STORAGE_KEYS.masterReport, null)
  );
  const [dailyHQEntries, setDailyHQEntries] = useState<DailyHQEntry[]>(() =>
    readStoredJson<DailyHQEntry[]>(STORAGE_KEYS.dailyHQ, [])
  );
  const [dailyHQSource, setDailyHQSource] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.dailyHQSource) ?? '';
    } catch {
      return '';
    }
  });
  const [isLoadingMaster, setIsLoadingMaster] = useState<boolean>(false);
  const [masterLoadError, setMasterLoadError] = useState<string | null>(null);

  const [records, setRecords] = useState<SaleRecord[]>(() =>
    readStoredJson<SaleRecord[]>(STORAGE_KEYS.records, SAMPLE_MR_ABSORBER_RECORDS)
  );
  const [datasetMeta, setDatasetMeta] = useState<DatasetMeta>(() =>
    readStoredJson<DatasetMeta>(STORAGE_KEYS.meta, SAMPLE_DATASET_META)
  );
  const [targets] = useState<TargetConfig>(() =>
    readStoredJson<TargetConfig>(STORAGE_KEYS.targets, DEFAULT_TARGETS)
  );
  const [lang, setLang] = useState<Language>(() => {
    const stored = localStorage.getItem(STORAGE_KEYS.lang);
    return stored === 'bm' ? 'bm' : 'en';
  });

  // Google Sheets OAuth & Live Auto-Sync State (tokens strictly in-memory via googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(() => Boolean(getGoogleAccessToken()));
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState<boolean>(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [sheetSyncError, setSheetSyncError] = useState<string | null>(null);
  const [lastSyncedMultiTab, setLastSyncedMultiTab] = useState<MultiTabParseResult | null>(null);
  const [dashboardTallyCheck, setDashboardTallyCheck] = useState<DashboardTallyCheck | null>(null);
  const [revenueInclusionMode, setRevenueInclusionMode] = useState<RevenueInclusionMode>('completed_or_active');

  const [gsheetUrl, setGsheetUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.gsheetUrl) ?? '';
    } catch {
      return '';
    }
  });
  const [autoSyncInterval, setAutoSyncInterval] = useState<AutoSyncInterval>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.gsheetAutoSync);
      return saved === '15m' || saved === 'off' ? saved : '5m';
    } catch {
      return '5m';
    }
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [filters, setFilters] = useState<DashboardFilters>(INITIAL_FILTERS);
  const [chartGranularity, setChartGranularity] = useState<TrendGranularity>('auto');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [staffGmailMappings, setStaffGmailMappings] = useState<StaffGmailMapping[]>(() =>
    readStoredJson<StaffGmailMapping[]>(STORAGE_KEYS.staffMappings, [])
  );
  const [permissionConfig, setPermissionConfig] = useState<StaffPermissionConfig>(() => {
    const stored = readStoredJson<Partial<StaffPermissionConfig> | null>(
      STORAGE_KEYS.permissionConfig,
      null
    );
    return {
      ...DEFAULT_STAFF_PERMISSION_CONFIG,
      ...(stored ?? {}),
      allowedStaffTabs:
        Array.isArray(stored?.allowedStaffTabs) && stored.allowedStaffTabs.length > 0
          ? stored.allowedStaffTabs
          : DEFAULT_STAFF_PERMISSION_CONFIG.allowedStaffTabs,
      recommendedWidgetIds:
        Array.isArray(stored?.recommendedWidgetIds) && stored.recommendedWidgetIds.length > 0
          ? stored.recommendedWidgetIds
          : DEFAULT_STAFF_PERMISSION_CONFIG.recommendedWidgetIds,
    };
  });
  const [simulatedStaffView, setSimulatedStaffView] = useState<boolean>(false);

  const loadBundledMasterSheet = useCallback(async () => {
    setIsLoadingMaster(true);
    setMasterLoadError(null);
    try {
      const res = await fetch(MASTER_CSV_URL);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const csvText = await res.text();
      const parsed = parseMasterReportCsv(csvText, 'Sales Performance Report 2026 (Master).csv');
      setMasterReport(parsed);
    } catch {
      setMasterLoadError('Unable to load the 2026 Master Sheet file.');
    } finally {
      setIsLoadingMaster(false);
    }
  }, []);

  useEffect(() => {
    if (!masterReport) {
      loadBundledMasterSheet();
    }
  }, [masterReport, loadBundledMasterSheet]);

  // Verify Firestore connectivity on startup + initialize Firebase Auth state observer
  useEffect(() => {
    void testFirestoreConnection();
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(Boolean(getGoogleAccessToken()));
        setGoogleAuthError(null);
      },
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(Boolean(getGoogleAccessToken()));
      }
    );
    return unsubscribe;
  }, []);

  const isCurrentUserHeadOfSales = useMemo(
    () => isHeadOfSalesEmail(googleUser?.email, staffGmailMappings),
    [googleUser?.email, staffGmailMappings]
  );

  // Sync staff directory & visibility settings from Firestore when signed in with verified Gmail
  useEffect(() => {
    const uid = googleUser?.uid;
    const emailVerified = googleUser?.emailVerified;
    if (!uid || !emailVerified) return;

    let cancelled = false;
    const loadFromFirestore = async () => {
      try {
        const [remoteMappings, remoteConfig] = await Promise.all([
          fetchStaffDirectoryFromFirestore(isCurrentUserHeadOfSales),
          fetchStaffDashboardConfig(),
        ]);
        if (cancelled) return;
        if (remoteMappings.length > 0) {
          setStaffGmailMappings((prev) => {
            const byEmail = new Map(prev.map((m) => [m.email.toLowerCase(), m]));
            for (const m of remoteMappings) {
              byEmail.set(m.email.toLowerCase(), m);
            }
            return Array.from(byEmail.values());
          });
        }
        if (remoteConfig) {
          setPermissionConfig(remoteConfig);
        }
      } catch (err) {
        // Non-blocking fallback to localStorage cache if Firestore rules reject or network is offline
        console.warn('Firestore staff sync fallback:', err);
      }
    };
    void loadFromFirestore();
    return () => {
      cancelled = true;
    };
  }, [googleUser?.uid, googleUser?.emailVerified, isCurrentUserHeadOfSales]);

  // Persist staff directory & permission config locally for offline resilience
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.staffMappings, JSON.stringify(staffGmailMappings));
      localStorage.setItem(STORAGE_KEYS.permissionConfig, JSON.stringify(permissionConfig));
    } catch {
      // Ignore storage errors
    }
  }, [staffGmailMappings, permissionConfig]);

  // Persist non-sensitive config only
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.gsheetUrl, gsheetUrl);
      localStorage.setItem(STORAGE_KEYS.gsheetAutoSync, autoSyncInterval);
    } catch {
      // Ignore storage errors
    }
  }, [gsheetUrl, autoSyncInterval]);

  useEffect(() => {
    try {
      if (masterReport) {
        localStorage.setItem(STORAGE_KEYS.masterReport, JSON.stringify(masterReport));
      }
      localStorage.setItem(STORAGE_KEYS.dailyHQ, JSON.stringify(dailyHQEntries));
      localStorage.setItem(STORAGE_KEYS.dailyHQSource, dailyHQSource);
    } catch {
      // Ignore storage quota errors
    }
  }, [masterReport, dailyHQEntries, dailyHQSource]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.records, JSON.stringify(records));
      localStorage.setItem(STORAGE_KEYS.meta, JSON.stringify(datasetMeta));
    } catch {
      // Ignore storage quota errors
    }
  }, [records, datasetMeta]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lang, lang);
    } catch {
      // Ignore storage quota errors
    }
  }, [lang]);

  const handleSyncLiveGoogleSheet = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken ?? getGoogleAccessToken();
      if (!token) {
        setHasGoogleToken(false);
        setSheetSyncError(
          lang === 'bm'
            ? 'Sila log masuk dengan Google terlebih dahulu untuk membaca Google Sheet.'
            : 'Please sign in with Google first to read your Google Sheet.'
        );
        return;
      }
      if (!gsheetUrl.trim()) {
        setSheetSyncError(
          lang === 'bm'
            ? 'Sila masukkan link atau ID Google Sheet anda.'
            : 'Please enter your Google Sheet URL or ID.'
        );
        return;
      }

      setIsSyncingSheets(true);
      setSheetSyncError(null);
      try {
        const payload = await fetchLiveSalesPerformanceSheet(gsheetUrl, token);
        setLastSyncedMultiTab(payload.multiTab);

        const activeMaster = payload.masterReport ?? masterReport;
        if (payload.masterReport) {
          setMasterReport(payload.masterReport);
        }

        if (payload.multiTab.dailyHQFound) {
          setDailyHQEntries(payload.multiTab.dailyHQEntries);
          const hqSummary = payload.multiTab.tabSummaries.find((s) => s.specId === 'daily_hq');
          setDailyHQSource(
            `${payload.spreadsheetTitle} · ${hqSummary?.matchedSheetTitle || 'Data Daily Sales Report HQ'}`
          );
        }

        // Overview strictly refers to Data 1 (canonical ledger) to avoid double-counting sub-channel tabs
        const primaryRecords =
          payload.multiTab.data1Found && payload.multiTab.data1Records.length > 0
            ? payload.multiTab.data1Records
            : payload.multiTab.records;

        if (primaryRecords.length > 0) {
          const tally = reconcileData1WithDashboardSales(
            primaryRecords,
            activeMaster,
            payload.dashboardTabTitle || 'Dashboard Sales'
          );
          setDashboardTallyCheck(tally);
          setRevenueInclusionMode(
            tally ? tally.inclusionMode : payload.multiTab.data1Found ? 'all_active' : 'completed_or_active'
          );

          // If user hasn't picked a custom date yet and Dashboard Sales specifies a period, default to it so Data 1 tallies immediately
          if (tally?.dashboardStartDate && tally?.dashboardEndDate) {
            setFilters((prev) =>
              prev.datePreset === 'all'
                ? {
                    ...prev,
                    datePreset: 'custom',
                    startDate: tally.dashboardStartDate!,
                    endDate: tally.dashboardEndDate!,
                  }
                : prev
            );
          }

          setRecords(primaryRecords);
          setDatasetMeta({
            sourceName: payload.multiTab.data1Found
              ? `${payload.spreadsheetTitle} · Data 1`
              : `${payload.spreadsheetTitle} (Live)`,
            importedAt: payload.multiTab.syncedAt,
            isSample: false,
            rowCount: primaryRecords.length,
            hasCostData: payload.multiTab.hasCostData,
            currency: 'RM',
          });
          setActiveTab((prev) => (prev === 'sheet' ? 'overview' : prev));
        } else if (payload.masterReport || payload.multiTab.dailyHQFound) {
          setDashboardTallyCheck(null);
          setActiveTab((prev) => (prev === 'sheet' ? 'overview' : prev));
        } else {
          setDashboardTallyCheck(null);
          setSheetSyncError(
            lang === 'bm'
              ? `Sheet "${payload.spreadsheetTitle}" dibuka, tetapi tiada baris jualan bertarikh sah dijumpai dalam Data 1 atau tab lain.`
              : `Opened "${payload.spreadsheetTitle}", but no dated sales rows were found in Data 1 or the configured tabs.`
          );
        }
      } catch (err) {
        if (err instanceof GoogleSheetsAuthError) {
          clearGoogleAccessToken();
          setHasGoogleToken(false);
          setSheetSyncError(
            lang === 'bm'
              ? 'Sesi Google anda telah tamat tempoh. Sila klik "Sign in with Google" semula.'
              : err.message
          );
        } else {
          setSheetSyncError(
            err instanceof Error
              ? err.message
              : lang === 'bm'
              ? 'Gagal menyegerakkan Google Sheet.'
              : 'Failed to sync Google Sheet.'
          );
        }
      } finally {
        setIsSyncingSheets(false);
      }
    },
    [gsheetUrl, lang, masterReport]
  );

  // Automatic background refresh when Google Sheet is connected
  useEffect(() => {
    if (!hasGoogleToken || !gsheetUrl.trim() || autoSyncInterval === 'off') {
      return;
    }
    const intervalMs = autoSyncInterval === '15m' ? 15 * 60 * 1000 : 5 * 60 * 1000;
    const timer = window.setInterval(() => {
      void handleSyncLiveGoogleSheet();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasGoogleToken, gsheetUrl, autoSyncInterval, handleSyncLiveGoogleSheet]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setGoogleAuthError(null);
    setSheetSyncError(null);
    try {
      const { user, accessToken } = await signInWithGoogleSheets();
      setGoogleUser(user);
      setHasGoogleToken(true);
      if (!isHeadOfSalesEmail(user.email, staffGmailMappings)) {
        setActiveTab('sales-target');
      }
      if (gsheetUrl.trim()) {
        await handleSyncLiveGoogleSheet(accessToken);
      }
    } catch (err) {
      setGoogleAuthError(
        err instanceof Error
          ? err.message
          : lang === 'bm'
          ? 'Log masuk Google dibatalkan atau gagal.'
          : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleStaffGoogleSignIn = async () => {
    setIsSigningIn(true);
    setGoogleAuthError(null);
    try {
      const user = await signInWithStaffGmail();
      setGoogleUser(user);
      setHasGoogleToken(Boolean(getGoogleAccessToken()));
      if (!isHeadOfSalesEmail(user.email, staffGmailMappings)) {
        setActiveTab('sales-target');
      }
    } catch (err) {
      setGoogleAuthError(
        err instanceof Error
          ? err.message
          : lang === 'bm'
          ? 'Log masuk Gmail dibatalkan atau gagal.'
          : 'Staff Gmail sign-in was cancelled or failed.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSaveStaffMapping = async (mapping: {
    email: string;
    staffName: string;
    role: UserAppRole;
    allowedTabs?: DashboardTab[];
  }) => {
    const cleanEmail = mapping.email.trim().toLowerCase();
    const hasExplicitAllowedTabs = Object.prototype.hasOwnProperty.call(mapping, 'allowedTabs');
    const previous = staffGmailMappings.find((m) => m.email.toLowerCase() === cleanEmail);
    const nextAllowedTabs = hasExplicitAllowedTabs ? mapping.allowedTabs : previous?.allowedTabs;
    const nextEntry: StaffGmailMapping = {
      email: cleanEmail,
      staffName: mapping.staffName.trim(),
      role: isCurrentUserHeadOfSales ? mapping.role : 'staff',
      ...(nextAllowedTabs && nextAllowedTabs.length > 0 ? { allowedTabs: nextAllowedTabs } : {}),
      updatedAt: new Date().toISOString(),
    };
    setStaffGmailMappings((prev) => {
      const filtered = prev.filter((m) => m.email.toLowerCase() !== cleanEmail);
      return [nextEntry, ...filtered];
    });
    if (googleUser && googleUser.emailVerified) {
      await upsertStaffDirectoryInFirestore(nextEntry, isCurrentUserHeadOfSales);
    }
  };

  const handleDeleteStaffMapping = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    setStaffGmailMappings((prev) => prev.filter((m) => m.email.toLowerCase() !== cleanEmail));
    if (googleUser && googleUser.emailVerified && isCurrentUserHeadOfSales) {
      await deleteStaffDirectoryInFirestore(cleanEmail);
    }
  };

  const handleSavePermissionConfig = async (nextConfig: StaffPermissionConfig) => {
    setPermissionConfig(nextConfig);
    if (googleUser && googleUser.emailVerified && isCurrentUserHeadOfSales) {
      await saveStaffDashboardConfig(nextConfig);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogle();
    setGoogleUser(null);
    setHasGoogleToken(false);
    setSheetSyncError(null);
  };

  const t = getCopy(lang);
  const isBm = lang === 'bm';
  const hasLiveData1 = !datasetMeta.isSample;

  const filterOptions = useMemo(() => {
    const branches = Array.from(new Set(records.map((r) => r.branch))).sort();
    const channels = Array.from(new Set(records.map((r) => r.channel))).sort();
    const staff = Array.from(new Set(records.map((r) => r.salesperson))).sort();
    const categories = Array.from(new Set(records.map((r) => r.category))).sort();
    return { branches, channels, staff, categories };
  }, [records]);

  const availableYears = useMemo(() => {
    const yrs = new Set<string>(['2026', '2025']);
    for (const r of records) {
      const y = r.date.slice(0, 4);
      if (/^\d{4}$/.test(y)) yrs.add(y);
    }
    for (const h of dailyHQEntries) {
      const y = h.date.slice(0, 4);
      if (/^\d{4}$/.test(y)) yrs.add(y);
    }
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [records, dailyHQEntries]);

  const filteredRecords = useMemo(() => filterSaleRecords(records, filters), [records, filters]);

  const analytics = useMemo(
    () =>
      computeSalesAnalytics(records, filters, targets, chartGranularity, revenueInclusionMode),
    [records, filters, targets, chartGranularity, revenueInclusionMode]
  );

  const masterDateSummary = useMemo(() => {
    if (!masterReport) return undefined;
    return resolveMasterDateRange(
      masterReport,
      filters.datePreset,
      filters.startDate,
      filters.endDate
    );
  }, [masterReport, filters.datePreset, filters.startDate, filters.endDate]);

  const hasActiveFilters =
    filters.datePreset !== 'all' ||
    filters.branch !== 'all' ||
    filters.channel !== 'all' ||
    filters.category !== 'all' ||
    filters.salesperson !== 'all' ||
    filters.status !== 'all' ||
    filters.search.trim() !== '';

  const handleFilterChange = (patch: Partial<DashboardFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleApplyDataset = (nextRecords: SaleRecord[], nextMeta: DatasetMeta) => {
    setRecords(nextRecords);
    setDatasetMeta(nextMeta);
    setLastSyncedMultiTab(null);
    const tally = reconcileData1WithDashboardSales(
      nextRecords,
      masterReport,
      'Dashboard Sales'
    );
    setDashboardTallyCheck(tally);
    setRevenueInclusionMode(tally ? tally.inclusionMode : 'completed_or_active');
    setFilters(INITIAL_FILTERS);
    setActiveTab('overview');
  };

  const handleApplyMasterReport = (nextReport: MasterSalesReport) => {
    setMasterReport(nextReport);
    setActiveTab('overview');
  };

  const handleApplyDailyHQEntries = (entries: DailyHQEntry[], sourceName: string) => {
    setDailyHQEntries(entries);
    setDailyHQSource(sourceName);
  };

  const handleResetSample = () => {
    setRecords(SAMPLE_MR_ABSORBER_RECORDS);
    setDatasetMeta(SAMPLE_DATASET_META);
    setLastSyncedMultiTab(null);
    setDashboardTallyCheck(null);
    setRevenueInclusionMode('completed_or_active');
    setFilters(INITIAL_FILTERS);
  };

  const handleAddRecord = (record: SaleRecord) => {
    setRecords((prev) => [record, ...prev]);
    setDatasetMeta((prev) => ({
      ...prev,
      rowCount: prev.rowCount + 1,
      hasCostData: prev.hasCostData || record.cost !== null,
    }));
  };

  const handleExportCsv = () => {
    const csv = recordsToCsv(filteredRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mr-absorber-sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const allNavItems: { id: DashboardTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: isBm ? 'Ringkasan' : 'Overview', icon: BarChart3 },
    { id: 'sales-target', label: 'Sales Target', icon: Target },
    { id: 'b2b', label: isBm ? 'B2B & Dealer' : 'B2B & Dealers', icon: Building2 },
    { id: 'b2c', label: isBm ? 'Saluran B2C' : 'B2C Channels', icon: ShoppingBag },
    { id: 'workshop', label: isBm ? 'Bengkel & Leads' : 'Workshop & Leads', icon: Wrench },
    { id: 'products', label: t.navProducts, icon: Package },
    { id: 'transactions', label: isBm ? 'Data 1 & Transaksi' : 'Data 1 & Transactions', icon: ReceiptText },
    { id: 'sheet', label: t.navSheet, icon: FileSpreadsheet },
    { id: 'settings', label: isBm ? 'Tetapan' : 'Settings', icon: Settings },
  ];

  const currentUserMapping = useMemo(() => {
    const email = googleUser?.email?.trim().toLowerCase();
    if (!email) return undefined;
    return staffGmailMappings.find((m) => m.email.trim().toLowerCase() === email);
  }, [googleUser?.email, staffGmailMappings]);

  const effectiveIsAdmin = simulatedStaffView ? false : isCurrentUserHeadOfSales;
  const effectiveIsSignedIn = simulatedStaffView ? true : Boolean(googleUser);

  const tabAccess = useMemo(
    () =>
      resolveStaffTabAccess(
        effectiveIsAdmin,
        effectiveIsSignedIn,
        permissionConfig,
        currentUserMapping
      ),
    [effectiveIsAdmin, effectiveIsSignedIn, permissionConfig, currentUserMapping]
  );

  const navItems = useMemo(
    () => allNavItems.filter((item) => tabAccess.allowedTabs.includes(item.id)),
    [allNavItems, tabAccess.allowedTabs]
  );

  const isRestrictedStaffSession =
    (Boolean(googleUser) && !isCurrentUserHeadOfSales) || simulatedStaffView;

  useEffect(() => {
    if (!tabAccess.allowedTabs.includes(activeTab)) {
      setActiveTab(tabAccess.allowedTabs[0] ?? 'sales-target');
    }
  }, [activeTab, tabAccess.allowedTabs]);

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const switchTab = (tabId: DashboardTab) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const showLedgerSubFilters = activeTab === 'products' || activeTab === 'transactions';

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/35 z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Clean Minimal Unified Sidebar */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-60 bg-white border-r border-slate-200/80 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="px-3.5 py-3 border-b border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 rounded-lg overflow-hidden border border-slate-200/60 bg-[#0d1936]">
                <img
                  src="/assets/aistudio/og-mrabsorber-111_6bbefc84.jpg"
                  alt="Mr. Absorber Logo"
                  className="w-full h-11 object-cover object-center block"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="px-0.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>{t.departmentLabel}</span>
              <span className="text-slate-400">{isBm ? 'Laporan' : 'Report'}</span>
            </div>
          </div>

          <nav className="p-3 space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-red-400' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Clean Sidebar Footer: Staff Gmail Login + Language Switcher + Report Source */}
        <div className="p-4 border-t border-slate-200/80 space-y-3 text-xs">
          {/* Staff Gmail Login / Active Profile */}
          <div className="space-y-2 pb-2.5 border-b border-slate-100">
            {googleUser ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-red-600">
                    {isCurrentUserHeadOfSales
                      ? isBm
                        ? 'Ketua Jualan'
                        : 'Head of Sales'
                      : isBm
                      ? 'Staf Jualan'
                      : 'Sales Staff'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignOut()}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900"
                  >
                    <LogOut className="w-3 h-3" aria-hidden="true" />
                    <span>{isBm ? 'Keluar' : 'Sign out'}</span>
                  </button>
                </div>
                <div className="text-slate-800 font-medium truncate" title={googleUser.email ?? ''}>
                  {googleUser.email}
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void handleStaffGoogleSignIn()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isBm ? 'Log Masuk Gmail Staf' : 'Staff Gmail Login'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">{isBm ? 'Bahasa' : 'Language'}</span>
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md" role="group" aria-label="Language switch">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                  lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('bm')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                  lang === 'bm' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                BM
              </button>
            </div>
          </div>

          <div className="space-y-1 pt-2 border-t border-slate-100">
            <div className="text-slate-400 font-medium">
              {isBm ? 'Sumber Laporan' : 'Report Source'}
            </div>
            <div
              className="text-slate-800 font-medium truncate"
              title={masterReport ? masterReport.sourceName : datasetMeta.sourceName}
            >
              {masterReport ? masterReport.sourceName : datasetMeta.sourceName}
            </div>
            <div className="text-slate-500 tabular-nums">
              {masterReport ? masterReport.periodLabel : datasetMeta.sourceName}
            </div>
            {hasLiveData1 && (
              <div className="text-[11px] text-emerald-700 font-medium tabular-nums">
                Data 1 · {records.length.toLocaleString('en-MY')} {isBm ? 'rekod' : 'rows'}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar: Breadcrumbs Left — Max 2 Actions Right */}
        <header className="bg-white/95 backdrop-blur-xs border-b border-slate-200/80 h-14 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="lg:hidden rounded overflow-hidden shrink-0">
              <img
                src="/assets/aistudio/og-mrabsorber-111_6bbefc84.jpg"
                alt="Mr. Absorber"
                className="h-6 w-auto object-cover block"
              />
            </div>
            <div className="flex items-center gap-2 text-[13px] min-w-0 truncate">
              <span className="font-semibold text-slate-900 whitespace-nowrap hidden sm:inline">
                {t.departmentLabel} · {t.reportTitle}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-700 font-medium truncate">{activeNavLabel}</span>
              {masterReport && (
                <span className="hidden md:inline text-slate-400 text-xs tabular-nums whitespace-nowrap">
                  · {masterReport.periodLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {simulatedStaffView && (
              <button
                type="button"
                onClick={() => {
                  setSimulatedStaffView(false);
                  setActiveTab('settings');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{isBm ? 'Tamat Mod Staf' : 'Exit Staff Preview'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.printReportBtn}</span>
            </button>
            {tabAccess.allowedTabs.includes('sheet') && (
              <button
                type="button"
                onClick={() => switchTab('sheet')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.importSheetBtn}</span>
              </button>
            )}
          </div>
        </header>

        {/* Global Adjustable Year / Month / Day Date Picker Bar */}
        {activeTab !== 'sheet' && activeTab !== 'settings' && (
          <DateRangeBar
            lang={lang}
            datePreset={filters.datePreset}
            startDate={filters.startDate}
            endDate={filters.endDate}
            availableYears={availableYears}
            isLiveSheetsConnected={Boolean(lastSyncedMultiTab)}
            isSyncing={isSyncingSheets}
            hasGoogleSession={hasGoogleToken}
            canOpenGoogleSync={tabAccess.allowedTabs.includes('sheet')}
            lastSyncedAt={lastSyncedMultiTab?.syncedAt ?? null}
            onDateChange={(patch) => handleFilterChange(patch)}
            onOpenGoogleSync={() => switchTab('sheet')}
            onQuickSync={() => void handleSyncLiveGoogleSheet()}
          />
        )}

        {/* Channel & Branch Sub-Filters (Products & Transactions Tabs) */}
        {showLedgerSubFilters && (
          <div className="bg-slate-50/70 border-b border-slate-200/80 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by branch"
                value={filters.branch}
                onChange={(e) => handleFilterChange({ branch: e.target.value })}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
              >
                <option value="all">{t.allBranches}</option>
                {filterOptions.branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by sales channel"
                value={filters.channel}
                onChange={(e) => handleFilterChange({ channel: e.target.value })}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
              >
                <option value="all">{t.allChannels}</option>
                {filterOptions.channels.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  {t.resetFilters}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {/* Print Header with Official Mr. Absorber Logo */}
          <div className="hidden print:flex items-center justify-between pb-4 mb-5 border-b border-slate-300">
            <div className="flex items-center gap-3">
              <div className="rounded-md overflow-hidden">
                <img
                  src="/assets/aistudio/og-mrabsorber-111_6bbefc84.jpg"
                  alt="Mr. Absorber"
                  className="h-9 w-auto object-cover block"
                />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {t.brand} — {t.departmentLabel}
                </div>
                <div className="text-xs text-slate-600">{t.reportTitle}</div>
              </div>
            </div>
            <div className="text-right text-xs text-slate-500 tabular-nums">
              {masterReport ? masterReport.periodLabel : datasetMeta.sourceName}
            </div>
          </div>

          {activeTab === 'overview' && (
            <>
              {isLoadingMaster && !masterReport && (
                <div className="bg-white border border-slate-200/90 rounded-xl p-12 text-center text-sm text-slate-500">
                  {isBm ? 'Memuatkan data Laporan Sales...' : 'Loading Sales Performance Report...'}
                </div>
              )}

              {masterLoadError && !masterReport && (
                <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3 mb-6">
                  <div className="text-sm font-medium text-red-700">{masterLoadError}</div>
                  <button
                    type="button"
                    onClick={loadBundledMasterSheet}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white"
                  >
                    {isBm ? 'Cuba Semula' : 'Retry'}
                  </button>
                </div>
              )}

              {masterReport ? (
                <MasterOverviewView
                  report={masterReport}
                  lang={lang}
                  dateSummary={masterDateSummary}
                  liveAnalytics={analytics}
                  liveRecords={records}
                  hasLiveData1={hasLiveData1}
                  tallyCheck={dashboardTallyCheck}
                  filters={filters}
                  chartGranularity={chartGranularity}
                  onGranularityChange={setChartGranularity}
                  onApplyDashboardPeriod={() => {
                    if (dashboardTallyCheck?.dashboardStartDate && dashboardTallyCheck?.dashboardEndDate) {
                      handleFilterChange({
                        datePreset: 'custom',
                        startDate: dashboardTallyCheck.dashboardStartDate,
                        endDate: dashboardTallyCheck.dashboardEndDate,
                      });
                    }
                  }}
                  onNavigateTab={(tab) => switchTab(tab)}
                  onConnectLiveSheets={() => switchTab('sheet')}
                />
              ) : (
                !isLoadingMaster && (
                  <OverviewView
                    analytics={analytics}
                    filters={filters}
                    lang={lang}
                    granularity={chartGranularity}
                    tallyCheck={dashboardTallyCheck}
                    onGranularityChange={setChartGranularity}
                    onApplyDashboardPeriod={() => {
                      if (dashboardTallyCheck?.dashboardStartDate && dashboardTallyCheck?.dashboardEndDate) {
                        handleFilterChange({
                          datePreset: 'custom',
                          startDate: dashboardTallyCheck.dashboardStartDate,
                          endDate: dashboardTallyCheck.dashboardEndDate,
                        });
                      }
                    }}
                    onFilterChange={handleFilterChange}
                    onNavigateTab={(tab) => switchTab(tab)}
                    onResetFilters={handleResetFilters}
                  />
                )
              )}
            </>
          )}

          {activeTab === 'sales-target' && masterReport && (
            <SalesTargetView
              report={masterReport}
              lang={lang}
              dateSummary={masterDateSummary}
              records={records}
              hasLiveData1={hasLiveData1}
              dailyHQEntries={dailyHQEntries}
              googleUser={googleUser}
              isHeadOfSales={isCurrentUserHeadOfSales || !googleUser}
              isSigningIn={isSigningIn}
              authError={googleAuthError}
              mappings={staffGmailMappings}
              permissionConfig={permissionConfig}
              lockSalesTargetToOwnName={tabAccess.lockSalesTargetToOwnName}
              canViewCompanyTargets={tabAccess.canViewCompanyTargets}
              simulatedStaffView={simulatedStaffView}
              onStaffSignIn={() => void handleStaffGoogleSignIn()}
              onSignOut={() => void handleGoogleSignOut()}
              onSaveSelfMapping={handleSaveStaffMapping}
              onConnectLiveSheets={() => switchTab('sheet')}
              onOpenSettings={tabAccess.canAccessSettings ? () => switchTab('settings') : undefined}
            />
          )}

          {activeTab === 'b2b' && masterReport && (
            <MasterB2BView report={masterReport} lang={lang} />
          )}

          {activeTab === 'b2c' && masterReport && (
            <MasterB2CView
              report={masterReport}
              lang={lang}
              dateSummary={masterDateSummary}
            />
          )}

          {activeTab === 'settings' && masterReport && tabAccess.canAccessSettings && (
            <SettingsView
              report={masterReport}
              lang={lang}
              googleUser={googleUser}
              mappings={staffGmailMappings}
              permissionConfig={permissionConfig}
              simulatedStaffView={simulatedStaffView}
              onToggleSimulatedStaffView={setSimulatedStaffView}
              onSaveMapping={handleSaveStaffMapping}
              onDeleteMapping={handleDeleteStaffMapping}
              onSavePermissionConfig={handleSavePermissionConfig}
            />
          )}

          {activeTab === 'workshop' && masterReport && (
            <MasterWorkshopView
              report={masterReport}
              lang={lang}
              dailyHQEntries={dailyHQEntries}
              dailyHQSource={dailyHQSource}
              filters={filters}
              hasGoogleSession={hasGoogleToken && Boolean(gsheetUrl.trim())}
              isSyncing={isSyncingSheets}
              onApplyDailyHQEntries={handleApplyDailyHQEntries}
              onConnectLiveSheets={() => switchTab('sheet')}
              onQuickSync={() => void handleSyncLiveGoogleSheet()}
            />
          )}

          {activeTab === 'products' && (
            <ProductsView
              analytics={analytics}
              filters={filters}
              lang={lang}
              onFilterChange={handleFilterChange}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              records={filteredRecords}
              filters={filters}
              lang={lang}
              onFilterChange={handleFilterChange}
              onExportCsv={handleExportCsv}
              onAddRecord={handleAddRecord}
            />
          )}

          {activeTab === 'sheet' && (
            <SheetImporterView
              datasetMeta={datasetMeta}
              lang={lang}
              activeMasterReport={masterReport}
              liveSync={{
                user: googleUser,
                hasToken: hasGoogleToken,
                isSigningIn,
                isSyncing: isSyncingSheets,
                authError: googleAuthError,
                syncError: sheetSyncError,
                sheetUrl: gsheetUrl,
                autoSyncInterval,
                lastSyncedMultiTab,
                tallyCheck: dashboardTallyCheck,
                onChangeSheetUrl: setGsheetUrl,
                onChangeAutoSync: setAutoSyncInterval,
                onGoogleSignIn: () => void handleGoogleSignIn(),
                onGoogleSignOut: () => void handleGoogleSignOut(),
                onSyncNow: () => void handleSyncLiveGoogleSheet(),
              }}
              onApplyDataset={handleApplyDataset}
              onApplyMasterReport={handleApplyMasterReport}
              onApplyDailyHQEntries={handleApplyDailyHQEntries}
              onReloadMasterSheet={loadBundledMasterSheet}
              onResetSample={handleResetSample}
              onExportCsv={handleExportCsv}
            />
          )}
        </main>
      </div>
    </div>
  );
}

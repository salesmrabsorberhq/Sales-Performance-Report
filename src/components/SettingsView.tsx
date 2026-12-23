import { useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  Eye,
  Lock,
  MailPlus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCog,
} from 'lucide-react';
import type { DashboardTab, Language } from '../types/sales';
import type { MasterSalesReport } from '../types/masterReport';
import type {
  StaffGmailMapping,
  StaffPermissionConfig,
  UserAppRole,
} from '../types/staffAuth';
import {
  ALL_NON_ADMIN_TABS,
  getAllKnownStaffNames,
} from '../utils/staffAnalytics';

interface SettingsViewProps {
  report: MasterSalesReport;
  lang: Language;
  googleUser: User | null;
  mappings: StaffGmailMapping[];
  permissionConfig: StaffPermissionConfig;
  simulatedStaffView: boolean;
  onToggleSimulatedStaffView: (next: boolean) => void;
  onSaveMapping: (mapping: {
    email: string;
    staffName: string;
    role: UserAppRole;
    allowedTabs?: DashboardTab[];
  }) => Promise<void> | void;
  onDeleteMapping: (email: string) => Promise<void> | void;
  onSavePermissionConfig: (nextConfig: StaffPermissionConfig) => Promise<void> | void;
}

const TAB_LABELS: {
  id: DashboardTab;
  en: string;
  bm: string;
  descEn: string;
  descBm: string;
}[] = [
  {
    id: 'overview',
    en: 'Overview',
    bm: 'Ringkasan (Overview)',
    descEn: 'Company 2026 totals, YoY comparison, and Head of Sales insights',
    descBm: 'Jumlah keseluruhan 2026 syarikat, perbandingan YoY & analitik HQ',
  },
  {
    id: 'sales-target',
    en: 'Sales Target',
    bm: 'Sales Target',
    descEn: 'Personal target scoreboard (or company targets if permitted below)',
    descBm: 'Dashboard sasaran peribadi staf (tertakluk pada tetapan Sales Target)',
  },
  {
    id: 'b2b',
    en: 'B2B & Dealers',
    bm: 'B2B & Dealer',
    descEn: 'All B2B dealer accounts, branches, and franchise sales rankings',
    descBm: 'Semua akaun dealer B2B, cawangan, dan jualan francais',
  },
  {
    id: 'b2c',
    en: 'B2C Channels',
    bm: 'Saluran B2C',
    descEn: 'TikTok, Shopee, Lazada, and offline retail channels breakdown',
    descBm: 'Prestasi saluran e-dagang TikTok, Shopee, Lazada dan jualan kedai',
  },
  {
    id: 'workshop',
    en: 'Workshop & Leads',
    bm: 'Bengkel & Leads',
    descEn: 'Daily HQ workshop bays, installation appointments, and leads',
    descBm: 'Slot bengkel harian HQ, appointment pelanggan, dan sumber leads',
  },
  {
    id: 'products',
    en: 'Products & SKUs',
    bm: 'Produk & SKU',
    descEn: 'Top-selling SKUs and product categories from Data 1',
    descBm: 'Senarai produk & SKU terlaris daripada Data 1',
  },
  {
    id: 'transactions',
    en: 'Data 1 & Transactions',
    bm: 'Data 1 & Transaksi',
    descEn: 'Full line-item transaction ledger from Data 1',
    descBm: 'Rekod transaksi terperinci daripada Data 1',
  },
  {
    id: 'sheet',
    en: 'Import Sheet',
    bm: 'Import Sheet',
    descEn: 'Connect or sync live Google Sheets & CSV uploads',
    descBm: 'Sambung Google Sheet langsung dan muat naik fail CSV/TSV',
  },
];

const PERSONAL_WIDGET_OPTIONS: {
  id: string;
  en: string;
  bm: string;
}[] = [
  {
    id: 'personal_target_kpi',
    en: '5-Metric Target Scoreboard (Target, Achievement RM, Attainment %, Outstanding RM & %)',
    bm: 'Kad Skor 5 Metrik Utama (Target, Achievement RM, Attainment %, Outstanding RM & %)',
  },
  {
    id: 'daily_run_rate',
    en: 'Daily Required Sales Pace (Remaining Working Days)',
    bm: 'Kadar Sasaran Jualan Harian Diperlukan (Baki Hari Bekerja)',
  },
  {
    id: 'monthly_actual_vs_target',
    en: '2026 Monthly Actual vs Target Performance Chart',
    bm: 'Graf Trend Bulanan 2026: Pencapaian vs Sasaran',
  },
  {
    id: 'assigned_b2b_accounts',
    en: 'Assigned B2B Dealer Accounts & Zero-Order Follow-Up Priority',
    bm: 'Senarai Akaun Dealer Di Bawah Seliaan & Keutamaan Follow-Up',
  },
  {
    id: 'workshop_appointments',
    en: 'HQ Workshop Appointments & Offline Retail Conversion (CR % / AOV)',
    bm: 'Rekod Appointment Bengkel HQ & Kadar Penukaran Retail',
  },
];

export function SettingsView({
  report,
  lang,
  googleUser,
  mappings,
  permissionConfig,
  simulatedStaffView,
  onToggleSimulatedStaffView,
  onSaveMapping,
  onDeleteMapping,
  onSavePermissionConfig,
}: SettingsViewProps) {
  const isBm = lang === 'bm';
  const knownStaff = useMemo(() => getAllKnownStaffNames(report), [report]);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteStaffName, setInviteStaffName] = useState(knownStaff[0] ?? 'Mohammad Hanif');
  const [inviteRole, setInviteRole] = useState<UserAppRole>('staff');
  const [useCustomTabsForInvite, setUseCustomTabsForInvite] = useState(false);
  const [inviteCustomTabs, setInviteCustomTabs] = useState<DashboardTab[]>(
    permissionConfig.allowedStaffTabs
  );
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    if (!email || !email.includes('@') || !inviteStaffName) {
      setFeedback(
        isBm
          ? 'Sila masukkan alamat Gmail staf dan pilih nama yang sah.'
          : 'Please enter a valid Gmail address and staff name.'
      );
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      await onSaveMapping({
        email,
        staffName: inviteStaffName,
        role: inviteRole,
        ...(useCustomTabsForInvite && inviteRole === 'staff'
          ? {
              allowedTabs:
                inviteCustomTabs.length > 0 ? inviteCustomTabs : ['sales-target'],
            }
          : {}),
      });
      setInviteEmail('');
      setUseCustomTabsForInvite(false);
      setFeedback(
        isBm
          ? `Jemputan log masuk untuk ${email} (${inviteStaffName}) berjaya disimpan.`
          : `Saved staff invite & access rules for ${email} (${inviteStaffName}).`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menyimpan rekod staf.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyInvite = async (email: string, staffName: string) => {
    const appUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://mrabsorber-sales.app';
    const message = isBm
      ? `Hai ${staffName}, sila log masuk ke Sistem Laporan Jualan Mr. Absorber menggunakan Gmail anda (${email}) di pautan berikut untuk melihat Sales Target individu anda: ${appUrl}`
      : `Hi ${staffName}, please sign in to the Mr. Absorber Sales Performance System using your Gmail (${email}) at ${appUrl} to view your individual Sales Target dashboard.`;
    try {
      await navigator.clipboard.writeText(message);
      setCopiedEmail(email);
      window.setTimeout(() => setCopiedEmail(null), 2500);
    } catch {
      setFeedback(message);
    }
  };

  const handleToggleGlobalTab = (tabId: DashboardTab) => {
    const current = new Set(permissionConfig.allowedStaffTabs);
    if (current.has(tabId)) {
      current.delete(tabId);
    } else {
      current.add(tabId);
    }
    const nextTabs = ALL_NON_ADMIN_TABS.filter((id) => current.has(id));
    void onSavePermissionConfig({
      ...permissionConfig,
      allowedStaffTabs: nextTabs.length > 0 ? nextTabs : ['sales-target'],
    });
  };

  const handleToggleStaffCustomTab = (mapping: StaffGmailMapping, tabId: DashboardTab) => {
    const base = new Set<DashboardTab>(
      mapping.allowedTabs && mapping.allowedTabs.length > 0
        ? mapping.allowedTabs
        : permissionConfig.allowedStaffTabs
    );
    if (base.has(tabId)) {
      base.delete(tabId);
    } else {
      base.add(tabId);
    }
    const nextTabs = ALL_NON_ADMIN_TABS.filter((id) => base.has(id));
    void onSaveMapping({
      email: mapping.email,
      staffName: mapping.staffName,
      role: mapping.role,
      allowedTabs: nextTabs.length > 0 ? nextTabs : ['sales-target'],
    });
  };

  const handleToggleWidget = (widgetId: string) => {
    const current = new Set(permissionConfig.recommendedWidgetIds);
    if (current.has(widgetId)) {
      current.delete(widgetId);
    } else {
      current.add(widgetId);
    }
    const nextWidgets = PERSONAL_WIDGET_OPTIONS.map((w) => w.id).filter((id) =>
      current.has(id)
    );
    void onSavePermissionConfig({
      ...permissionConfig,
      recommendedWidgetIds:
        nextWidgets.length > 0 ? nextWidgets : ['personal_target_kpi'],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Owner Staff-View Preview Bar */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>
              {isBm
                ? 'Kawalan Pentadbir & Akses Staf'
                : 'Owner Access Control & Staff Permissions'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-700 font-medium">
              {googleUser?.email ?? 'sales.mrabsorberhq@gmail.com'}
            </span>
          </div>
          <h1 className="text-lg font-semibold text-slate-900">
            {isBm
              ? 'Tetapan Jemputan Login Staf & Hak Paparan'
              : 'Staff Login Invites & Page Visibility Settings'}
          </h1>
          <p className="text-xs text-slate-500">
            {isBm
              ? 'Urus jemputan Gmail staf, pilih tajuk laporan yang boleh diakses oleh staf, dan kunci Sales Target peribadi.'
              : 'Invite staff Gmail accounts, choose which report sections staff can open, and lock Personal Sales Targets to logged-in staff only.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleSimulatedStaffView(!simulatedStaffView)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            simulatedStaffView
              ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
              : 'border-slate-200 text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {simulatedStaffView
              ? isBm
                ? 'Tamat Pratonton Mod Staf'
                : 'Exit Staff Preview'
              : isBm
              ? 'Uji Paparan Mod Staf'
              : 'Preview Staff View'}
          </span>
        </button>
      </section>

      {/* 1. Invite Staff Gmail Login & Directory */}
      <section className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <MailPlus className="w-4 h-4 text-slate-900 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                {isBm
                  ? '1. Jemput Staf Log Masuk Gmail (Invite Staff Login)'
                  : '1. Invite Staff Gmail Login & Directory'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {isBm
                ? 'Daftarkan e-mel Gmail setiap staf dan pautkan kepada nama mereka supaya mereka terus melihat Sales Target individu selepas log masuk.'
                : 'Register each staff Gmail and link it to their report name so their Personal Sales Target opens automatically on login.'}
            </p>
          </div>
          <span className="text-xs font-medium text-slate-600 tabular-nums">
            {mappings.length} {isBm ? 'akaun berdaftar' : 'registered accounts'}
          </span>
        </div>

        <form onSubmit={handleInviteSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="email"
              required
              aria-label={isBm ? 'Alamat Gmail staf untuk dijemput' : 'Staff Gmail address to invite'}
              placeholder={isBm ? 'cth: hanif.sales@gmail.com' : 'e.g. hanif.sales@gmail.com'}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="sm:col-span-5 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
            />
            <select
              aria-label={isBm ? 'Pilih nama staf dalam laporan' : 'Select staff name in report'}
              value={inviteStaffName}
              onChange={(e) => setInviteStaffName(e.target.value)}
              className="sm:col-span-4 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
            >
              {knownStaff.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label={isBm ? 'Peranan akses' : 'Access role'}
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserAppRole)}
              className="sm:col-span-3 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-slate-900"
            >
              <option value="staff">{isBm ? 'Staf Jualan' : 'Sales Staff'}</option>
              <option value="head_of_sales">{isBm ? 'Admin / Ketua Jualan' : 'Admin / Head of Sales'}</option>
            </select>
          </div>

          {inviteRole === 'staff' && (
            <div className="space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomTabsForInvite}
                  onChange={(e) => setUseCustomTabsForInvite(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>
                  {isBm
                    ? 'Tetapkan tajuk khas untuk staf ini sahaja (jika tidak ditanda, ikut Tetapan Umum di bawah)'
                    : 'Assign custom visible tabs just for this staff member (otherwise inherits Department defaults below)'}
                </span>
              </label>

              {useCustomTabsForInvite && (
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                  {TAB_LABELS.map((tab) => {
                    const checked = inviteCustomTabs.includes(tab.id);
                    return (
                      <label
                        key={tab.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs text-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? inviteCustomTabs.filter((id) => id !== tab.id)
                              : [...inviteCustomTabs, tab.id];
                            setInviteCustomTabs(next);
                          }}
                          className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                        />
                        <span>{isBm ? tab.bm : tab.en}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <MailPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isSaving
                  ? isBm
                    ? 'Menyimpan...'
                    : 'Saving...'
                  : isBm
                  ? 'Jemput & Simpan Akses Staf'
                  : 'Invite & Save Staff Access'}
              </span>
            </button>
            {feedback && (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{feedback}</span>
              </span>
            )}
          </div>
        </form>

        {/* Invited Staff List */}
        <div className="border-t border-slate-200 pt-3">
          {mappings.length === 0 ? (
            <div className="py-4 text-xs text-slate-500">
              {isBm
                ? 'Belum ada jemputan manual. Anda boleh menambah Gmail staf di atas atau menghantar pautan aplikasi untuk staf memautkan Gmail mereka.'
                : 'No invited staff accounts saved yet. Add a staff Gmail above to pre-assign their profile and permissions.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {mappings.map((m) => {
                const hasCustomTabs = Boolean(m.allowedTabs && m.allowedTabs.length > 0);
                const isEditingTabs = editingEmail === m.email;
                return (
                  <div key={m.email} className="py-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">{m.staffName}</div>
                        <div className="text-slate-500 mt-0.5">
                          {m.email} ·{' '}
                          <span className="font-medium text-slate-700">
                            {m.role === 'head_of_sales'
                              ? isBm
                                ? 'Admin / Ketua Jualan'
                                : 'Admin / Head of Sales'
                              : isBm
                              ? 'Staf Jualan'
                              : 'Sales Staff'}
                          </span>
                          {m.role === 'staff' && (
                            <>
                              {' · '}
                              <span>
                                {hasCustomTabs
                                  ? `${m.allowedTabs!.length} ${isBm ? 'tajuk khas' : 'custom tabs'}`
                                  : isBm
                                  ? 'Ikut Tetapan Umum'
                                  : 'Department Default'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {m.role === 'staff' && (
                          <button
                            type="button"
                            onClick={() => setEditingEmail(isEditingTabs ? null : m.email)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
                          >
                            <UserCog className="w-3 h-3" aria-hidden="true" />
                            <span>{isBm ? 'Tajuk Akses' : 'Edit Tabs'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite(m.email, m.staffName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {copiedEmail === m.email
                              ? isBm
                                ? 'Mesej Disalin!'
                                : 'Copied!'
                              : isBm
                              ? 'Salin Jemputan'
                              : 'Copy Invite'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteMapping(m.email)}
                          aria-label={`Padam akses ${m.email}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-slate-100 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {isEditingTabs && m.role === 'staff' && (
                      <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span>
                            {isBm
                              ? `Pilih tajuk yang ${m.staffName} dibenarkan lihat:`
                              : `Select sections ${m.staffName} is allowed to view:`}
                          </span>
                          {hasCustomTabs && (
                            <button
                              type="button"
                              onClick={() =>
                                void onSaveMapping({
                                  email: m.email,
                                  staffName: m.staffName,
                                  role: m.role,
                                  allowedTabs: undefined,
                                })
                              }
                              className="text-red-600 font-medium hover:underline"
                            >
                              {isBm ? 'Set semula ke Tetapan Umum' : 'Reset to Department Default'}
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {TAB_LABELS.map((tab) => {
                            const activeTabs =
                              m.allowedTabs && m.allowedTabs.length > 0
                                ? m.allowedTabs
                                : permissionConfig.allowedStaffTabs;
                            const isChecked = activeTabs.includes(tab.id);
                            return (
                              <label
                                key={tab.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-xs text-slate-800 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleStaffCustomTab(m, tab.id)}
                                  className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                                />
                                <span>{isBm ? tab.bm : tab.en}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. Per-Section (Tajuk) Visibility Permissions + 3. Sales Target Rules */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Per-Tajuk View Permissions */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-900 shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isBm
                    ? '2. Tetapan Paparan Staf Mengikut Tajuk'
                    : '2. Staff View Permissions by Section Title'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {isBm
                  ? 'Tentukan bahagian atau tajuk mana yang boleh dibuka oleh staf apabila mereka log masuk menggunakan Gmail.'
                  : 'Control exactly which sections and tabs non-admin staff can view when signed in with Gmail.'}
              </p>
            </div>
          </div>

          <label className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={permissionConfig.restrictStaffToPersonalView}
              onChange={(e) =>
                void onSavePermissionConfig({
                  ...permissionConfig,
                  restrictStaffToPersonalView: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span>
              <strong className="text-slate-900">
                {isBm
                  ? 'Aktifkan sekatan tajuk untuk staf bukan admin'
                  : 'Enforce section-by-section visibility restrictions for staff'}
              </strong>
              <span className="block text-slate-500 mt-0.5">
                {isBm
                  ? 'Bila ditanda, staf hanya dapat melihat tajuk yang diaktifkan di bawah sahaja (tab Settings sentiasa terhad kepada Owner).'
                  : 'When enabled, signed-in staff only see the checked sections below (Settings is always Owner-only).'}
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void onSavePermissionConfig({
                  ...permissionConfig,
                  restrictStaffToPersonalView: true,
                  allowedStaffTabs: ['sales-target', 'workshop'],
                })
              }
              className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {isBm ? 'Preset: Sales Target + Bengkel' : 'Preset: Sales Target + Workshop'}
            </button>
            <button
              type="button"
              onClick={() =>
                void onSavePermissionConfig({
                  ...permissionConfig,
                  restrictStaffToPersonalView: true,
                  allowedStaffTabs: ['overview', 'sales-target', 'b2b', 'b2c', 'workshop'],
                })
              }
              className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {isBm ? 'Preset: Laporan Jualan Lengkap' : 'Preset: Sales Reports Only'}
            </button>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {TAB_LABELS.map((tab) => {
              const isAllowed =
                !permissionConfig.restrictStaffToPersonalView ||
                permissionConfig.allowedStaffTabs.includes(tab.id);
              return (
                <label
                  key={tab.id}
                  className="py-2.5 flex items-start justify-between gap-3 text-xs cursor-pointer hover:bg-slate-50/50"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {isBm ? tab.bm : tab.en}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {isBm ? tab.descBm : tab.descEn}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!permissionConfig.restrictStaffToPersonalView}
                    checked={isAllowed}
                    onChange={() => handleToggleGlobalTab(tab.id)}
                    aria-label={`${isBm ? 'Benarkan staf lihat' : 'Allow staff view'} ${tab.en}`}
                    className="mt-1 rounded border-slate-300 text-slate-900 focus:ring-slate-900 disabled:opacity-50"
                  />
                </label>
              );
            })}
          </div>
        </div>

        {/* 3. Sales Target Specific Access & Widget Controls */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-900 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              {isBm
                ? '3. Tetapan Khas Bahagian Sales Target'
                : '3. Sales Target Access & Personal Dashboard Modules'}
            </h2>
          </div>

          <div className="space-y-3">
            <label className="p-3 border border-slate-200/80 rounded-lg flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={permissionConfig.lockSalesTargetToLoggedInStaff}
                onChange={(e) =>
                  void onSavePermissionConfig({
                    ...permissionConfig,
                    lockSalesTargetToLoggedInStaff: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                <strong className="text-slate-900">
                  {isBm
                    ? 'Hanya staf yang log masuk dapat akses nama masing-masing'
                    : 'Only signed-in staff can access their own name in Personal Sales Target'}
                </strong>
                <span className="block text-slate-500 mt-0.5">
                  {isBm
                    ? 'Menyekat pilihan nama staf lain di Personal Sales Target Scoreboard apabila staf log masuk — setiap staf hanya nampak sasaran dan prestasi diri sendiri.'
                    : 'Removes the staff selector dropdown for signed-in non-admin reps so each person sees only their own individual target and numbers.'}
                </span>
              </span>
            </label>

            <label className="p-3 border border-slate-200/80 rounded-lg flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={permissionConfig.allowStaffViewCompanyTargets}
                onChange={(e) =>
                  void onSavePermissionConfig({
                    ...permissionConfig,
                    allowStaffViewCompanyTargets: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                <strong className="text-slate-900">
                  {isBm
                    ? 'Benarkan staf lihat Sasaran Syarikat & Senarai Semua Staf'
                    : 'Allow staff to view Overall Company Targets & All-Staff Scoreboard'}
                </strong>
                <span className="block text-slate-500 mt-0.5">
                  {isBm
                    ? 'Jika dinyahaktif (disyorkan), staf hanya melihat Bahagian 3 (Dashboard Sasaran Peribadi) di tab Sales Target manakala Bahagian 1 & 2 kekal khas untuk Owner.'
                    : 'When unchecked (recommended), non-admin staff only see Section 3 (Personal Scoreboard) inside Sales Target while Sections 1 & 2 stay Owner-only.'}
                </span>
              </span>
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2">
            <div className="text-xs font-semibold text-slate-900">
              {isBm
                ? 'Modul Dipaparkan Dalam Dashboard Individu Staf'
                : 'Enabled Modules Inside Staff Personal Dashboard'}
            </div>
            <div className="divide-y divide-slate-100">
              {PERSONAL_WIDGET_OPTIONS.map((w) => {
                const enabled = permissionConfig.recommendedWidgetIds.includes(w.id);
                return (
                  <label
                    key={w.id}
                    className="py-2 flex items-center justify-between gap-3 text-xs text-slate-700 cursor-pointer"
                  >
                    <span>{isBm ? w.bm : w.en}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => handleToggleWidget(w.id)}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

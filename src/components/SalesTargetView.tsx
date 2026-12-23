import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  Lock,
  LogIn,
  LogOut,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Language, SaleRecord } from '../types/sales';
import type { DailyHQEntry, MasterSalesReport, StaffTargetRow } from '../types/masterReport';
import type {
  StaffGmailMapping,
  StaffPermissionConfig,
  UserAppRole,
} from '../types/staffAuth';
import type { MasterDateRangeSummary } from '../utils/masterDateFilter';
import {
  computeManagementTargetOverview,
  computePersonalStaffSummary,
  getAllKnownStaffNames,
  matchEmailToStaffName,
} from '../utils/staffAnalytics';
import { formatRM } from '../utils/i18n';
import { StaffMonthlyPerformanceChart } from './MasterCharts';
import { GrowthCell, GrowthComparisonTable } from './MasterOverviewView';

interface SalesTargetViewProps {
  report: MasterSalesReport;
  lang: Language;
  dateSummary?: MasterDateRangeSummary;
  records: SaleRecord[];
  hasLiveData1: boolean;
  dailyHQEntries: DailyHQEntry[];
  googleUser: User | null;
  isHeadOfSales: boolean;
  isSigningIn: boolean;
  authError: string | null;
  mappings: StaffGmailMapping[];
  permissionConfig: StaffPermissionConfig;
  lockSalesTargetToOwnName: boolean;
  canViewCompanyTargets: boolean;
  simulatedStaffView: boolean;
  onStaffSignIn: () => void;
  onSignOut: () => void;
  onSaveSelfMapping: (mapping: { email: string; staffName: string; role: UserAppRole }) => Promise<void> | void;
  onConnectLiveSheets: () => void;
  onOpenSettings?: () => void;
}

type ManagementHorizon = 'yearly' | 'monthly' | 'daily';
type AllStaffSubView = 'scoreboard' | 'matrix' | 'growth';
type DivisionGroup = 'b2b' | 'online' | 'offline';

export function SalesTargetView({
  report,
  lang,
  dateSummary,
  records,
  hasLiveData1,
  dailyHQEntries,
  googleUser,
  isHeadOfSales,
  isSigningIn,
  authError,
  mappings,
  permissionConfig,
  lockSalesTargetToOwnName,
  canViewCompanyTargets,
  simulatedStaffView,
  onStaffSignIn,
  onSignOut,
  onSaveSelfMapping,
  onConnectLiveSheets,
  onOpenSettings,
}: SalesTargetViewProps) {
  const isBm = lang === 'bm';
  const knownStaff = useMemo(() => getAllKnownStaffNames(report), [report]);
  const userEmail = googleUser?.email?.trim().toLowerCase() ?? '';
  const personalSectionRef = useRef<HTMLElement | null>(null);

  const matchedStaffForUser = useMemo(() => {
    if (!googleUser) return null;
    return matchEmailToStaffName(
      googleUser.email,
      googleUser.displayName,
      knownStaff,
      mappings
    );
  }, [googleUser, knownStaff, mappings]);

  const latestBlockLabel =
    report.monthlyTargets[report.monthlyTargets.length - 1]?.monthLabel ?? 'December 2026';

  const [managementHorizon, setManagementHorizon] = useState<ManagementHorizon>('yearly');
  const [allStaffSubView, setAllStaffSubView] = useState<AllStaffSubView>('scoreboard');
  const [matrixDivision, setMatrixDivision] = useState<DivisionGroup>('b2b');
  const [selectedScope, setSelectedScope] = useState<string>(
    dateSummary?.isFiltered ? 'DATE_BAR_RANGE' : latestBlockLabel
  );
  const [selectedStaff, setSelectedStaff] = useState<string>(
    knownStaff[0] ?? 'Mohammad Hanif'
  );
  const [selfLinkStaff, setSelfLinkStaff] = useState<string>(knownStaff[0] ?? '');
  const [formFeedback, setFormFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const effectiveScope =
    selectedScope === 'DATE_BAR_RANGE' && !dateSummary?.isFiltered
      ? latestBlockLabel
      : selectedScope;

  const isFiltered = Boolean(dateSummary?.isFiltered);
  const selectedSet = isFiltered ? new Set(dateSummary!.selectedMonthIndices) : null;

  // Management POV (Section 1: Year / Month / Daily)
  const managementOverview = useMemo(
    () =>
      computeManagementTargetOverview(
        report,
        records,
        dailyHQEntries,
        effectiveScope,
        hasLiveData1
      ),
    [report, records, dailyHQEntries, effectiveScope, hasLiveData1]
  );

  // All Staff Scoreboard (Section 2: Consolidated Staff & Targets)
  const aggregatedAnnualTargets = useMemo(() => {
    const map = new Map<string, StaffTargetRow>();
    for (const block of report.monthlyTargets) {
      for (const row of block.rows) {
        const existing = map.get(row.staffName);
        if (existing) {
          existing.target += row.target;
          existing.achievement += row.achievement;
          existing.outstandingRM += row.outstandingRM;
        } else {
          map.set(row.staffName, { ...row });
        }
      }
    }
    return Array.from(map.values())
      .map((r) => {
        const rem = r.target - r.achievement;
        return {
          ...r,
          outstandingRM: rem,
          achievePct: r.target > 0 ? (r.achievement / r.target) * 100 : 0,
          outstandingPct: r.target > 0 ? (rem / r.target) * 100 : 0,
        };
      })
      .sort((a, b) => b.achievement - a.achievement);
  }, [report.monthlyTargets]);

  const activeAllStaffTargetPeriod = useMemo(() => {
    if (isFiltered && dateSummary && effectiveScope === 'DATE_BAR_RANGE') {
      return dateSummary.staffTargetPeriod;
    }
    if (effectiveScope === 'FULL_YEAR') {
      const totalTarget = aggregatedAnnualTargets.reduce((s, r) => s + r.target, 0);
      const totalAchievement = aggregatedAnnualTargets.reduce((s, r) => s + r.achievement, 0);
      return {
        label: isBm ? 'Keseluruhan 2026 (Jan–Dis)' : 'Full Year 2026 (Jan–Dec)',
        rows: aggregatedAnnualTargets,
        totalTarget,
        totalAchievement,
        totalAchievePct: totalTarget > 0 ? (totalAchievement / totalTarget) * 100 : 0,
      };
    }
    const found = report.monthlyTargets.find((m) => m.monthLabel === effectiveScope);
    if (!found) {
      return {
        label: effectiveScope,
        rows: [],
        totalTarget: 0,
        totalAchievement: 0,
        totalAchievePct: 0,
      };
    }
    return {
      label: found.monthLabel,
      rows: found.rows,
      totalTarget: found.totalTarget,
      totalAchievement: found.totalAchievement,
      totalAchievePct: found.totalAchievePct,
    };
  }, [effectiveScope, report.monthlyTargets, aggregatedAnnualTargets, isFiltered, dateSummary, isBm]);

  const activeMatrixTrend =
    matrixDivision === 'b2b'
      ? { rows: report.staffTrends.b2b, total: report.staffTrends.b2bTotal }
      : matrixDivision === 'online'
      ? { rows: report.staffTrends.b2cOnline, total: report.staffTrends.b2cOnlineTotal }
      : { rows: report.staffTrends.b2cOffline, total: report.staffTrends.b2cOfflineTotal };

  const currentGrowthRows =
    matrixDivision === 'b2b'
      ? report.overallGrowth.repB2B
      : matrixDivision === 'online'
      ? report.overallGrowth.repB2COnline
      : report.overallGrowth.repB2COffline;

  const scopedTrendTotal = useMemo(() => {
    if (!isFiltered || !dateSummary) return activeMatrixTrend.total.totalSales;
    return dateSummary.selectedMonthIndices.reduce(
      (sum, idx) => sum + (activeMatrixTrend.total.months[idx] ?? 0),
      0
    );
  }, [isFiltered, dateSummary, activeMatrixTrend.total]);

  // Section 3: Personal Sales Target Scoreboard
  // Strict access check: when locked to logged-in staff only (or previewing staff mode), non-admin user ONLY sees their own mapped staff name!
  const isStaffLocked = lockSalesTargetToOwnName || simulatedStaffView;
  const activePersonalStaffName = isStaffLocked
    ? simulatedStaffView && !googleUser
      ? selectedStaff
      : matchedStaffForUser ?? ''
    : selectedStaff;

  const summary = useMemo(() => {
    if (!activePersonalStaffName) return null;
    return computePersonalStaffSummary(
      report,
      activePersonalStaffName,
      effectiveScope,
      dateSummary,
      dailyHQEntries
    );
  }, [report, activePersonalStaffName, effectiveScope, dateSummary, dailyHQEntries]);

  const enabledWidgets = new Set(permissionConfig.recommendedWidgetIds);
  const showWidget = (widgetId: string) =>
    !isStaffLocked || enabledWidgets.size === 0 || enabledWidgets.has(widgetId);

  const handleSelectStaffAndJump = (staffName: string) => {
    setSelectedStaff(staffName);
    personalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelfLinkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!userEmail || !selfLinkStaff) return;
    setIsSaving(true);
    setFormFeedback(null);
    try {
      await onSaveSelfMapping({
        email: userEmail,
        staffName: selfLinkStaff,
        role: 'staff',
      });
      setFormFeedback(
        isBm
          ? `Gmail ${userEmail} berjaya dipautkan kepada ${selfLinkStaff}.`
          : `Linked ${userEmail} to ${selfLinkStaff}.`
      );
    } catch (err) {
      setFormFeedback(err instanceof Error ? err.message : 'Gagal menyimpan pautan Gmail.');
    } finally {
      setIsSaving(false);
    }
  };

  const remainingDays = report.activeDealerTotal.remainingDays > 0 ? report.activeDealerTotal.remainingDays : 13;
  const clampedAttainBar = summary ? Math.min(Math.max(summary.achievePct, 0), 100) : 0;
  const targetExceeded = summary ? summary.outstandingRM <= 0 && summary.targetRM > 0 : false;
  const attainmentLabel = !summary
    ? ''
    : summary.targetRM <= 0
    ? isBm
      ? 'Tiada Sasaran Tetap'
      : 'No Fixed Target'
    : summary.achievePct >= 100
    ? isBm
      ? 'Melepasi Sasaran'
      : 'Target Exceeded'
    : summary.achievePct >= 80
    ? isBm
      ? 'Di Landasan Baik'
      : 'On Track'
    : isBm
    ? 'Perlu Pecutan'
    : 'Needs Push';

  return (
    <div className="space-y-6">
      {/* SECTION 1 (Owner / Management POV): Overall Sales Target & Achievement by Year / Month / Daily */}
      {canViewCompanyTargets && (
        <section
          aria-labelledby="management-target-heading"
          className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500">
                {isBm ? 'Bahagian 1 · Perspektif Pengurusan (Owner POV)' : 'Section 1 · Management Overview (Owner POV)'}
              </div>
              <h1 id="management-target-heading" className="text-lg font-semibold text-slate-900 mt-0.5">
                {isBm
                  ? 'Sasaran & Pencapaian Jualan Keseluruhan (Tahunan, Bulanan & Harian)'
                  : 'Overall Sales Target & Achievement (Year, Month & Daily)'}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Target horizon">
                <button
                  type="button"
                  onClick={() => setManagementHorizon('yearly')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    managementHorizon === 'yearly'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isBm ? 'Tahunan (Year)' : 'Yearly'}
                </button>
                <button
                  type="button"
                  onClick={() => setManagementHorizon('monthly')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    managementHorizon === 'monthly'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isBm ? 'Bulanan (Month)' : 'Monthly'}
                </button>
                <button
                  type="button"
                  onClick={() => setManagementHorizon('daily')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    managementHorizon === 'daily'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isBm ? 'Harian (Daily)' : 'Daily'}
                </button>
              </div>
            </div>
          </div>

          {managementHorizon === 'yearly' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border border-slate-200/80 rounded-xl overflow-hidden">
                <div className="p-4 bg-white">
                  <div className="text-xs font-medium text-slate-500">
                    {isBm ? 'Sasaran Tahunan 2026' : '2026 Annual Target'}
                  </div>
                  <div className="text-lg sm:text-xl font-semibold text-slate-900 mt-1.5 tabular-nums whitespace-nowrap">
                    {formatRM(managementOverview.yearly.targetRM, 2)}
                  </div>
                </div>

                <div className="p-4 bg-white border-l border-slate-200 lg:border-l-0">
                  <div className="text-xs font-medium text-slate-500">
                    {isBm ? 'Jumlah Dicapai 2026' : '2026 Achieved (RM)'}
                  </div>
                  <div className="text-lg sm:text-xl font-semibold text-slate-900 mt-1.5 tabular-nums whitespace-nowrap">
                    {formatRM(managementOverview.yearly.achievedRM, 2)}
                  </div>
                </div>

                <div className="p-4 bg-white">
                  <div className="text-xs font-medium text-slate-500">
                    {isBm ? 'Attainment (%)' : 'Annual Attainment (%)'}
                  </div>
                  <div className="text-lg sm:text-xl font-semibold text-emerald-700 mt-1.5 tabular-nums whitespace-nowrap">
                    {managementOverview.yearly.achievePct.toFixed(1)}%
                  </div>
                </div>

                <div className="p-4 bg-white border-l border-slate-200 lg:border-l-0">
                  <div className="text-xs font-medium text-slate-500">
                    {isBm ? 'Baki Sasaran (RM)' : 'Outstanding (RM)'}
                  </div>
                  <div className="text-lg sm:text-xl font-semibold text-red-600 mt-1.5 tabular-nums whitespace-nowrap">
                    {formatRM(managementOverview.yearly.outstandingRM, 2)}
                  </div>
                </div>

                <div className="p-4 bg-white col-span-2 lg:col-span-1">
                  <div className="text-xs font-medium text-slate-500">
                    {isBm ? 'Baki (%) · YoY 2025' : 'Outstanding (%) · YoY'}
                  </div>
                  <div className="text-lg sm:text-xl font-semibold text-slate-900 mt-1.5 tabular-nums flex items-baseline gap-2 whitespace-nowrap">
                    <span>{managementOverview.yearly.outstandingPct.toFixed(1)}%</span>
                    <span className="text-xs">
                      <GrowthCell pct={managementOverview.yearly.yoyPct} />
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {managementOverview.yearly.divisions.map((div) => (
                  <div
                    key={div.label}
                    className="border border-slate-200/80 rounded-lg px-4 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-700">{div.label}</div>
                      <div className="text-slate-500 tabular-nums">
                        {div.sharePct.toFixed(1)}% {isBm ? 'daripada jumlah 2026' : 'of 2026 total'}
                      </div>
                    </div>
                    <div className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRM(div.amount, 2)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {managementHorizon === 'monthly' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {isBm
                    ? 'Klik mana-mana bulan untuk memfokuskan jadual staf dan papan markah individu di bawah.'
                    : 'Click any month row to focus the staff scoreboard and individual dashboard below.'}
                </span>
                <span className="tabular-nums font-medium text-slate-700">
                  {isBm ? 'Penanda aras bulanan syarikat:' : 'Monthly company benchmark:'}{' '}
                  {formatRM(managementOverview.yearly.targetRM / 12, 0)} / {isBm ? 'bln' : 'mo'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="text-left py-2.5 pr-3 font-medium">{isBm ? 'Bulan' : 'Month'}</th>
                      <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Jualan Syarikat (RM)' : 'Company Actual (RM)'}</th>
                      <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Sasaran Syarikat (RM)' : 'Monthly Benchmark (RM)'}</th>
                      <th className="text-right py-2.5 px-3 font-medium">Attainment %</th>
                      <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Sasaran Staf (RM)' : 'Staff Pool Target'}</th>
                      <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Capai Staf %' : 'Staff %'}</th>
                      <th className="text-right py-2.5 pl-3 font-medium">YoY %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {managementOverview.monthly.map((m) => {
                      const isSelected = effectiveScope === m.monthLabel;
                      return (
                        <tr
                          key={m.monthLabel}
                          className={`transition-colors ${
                            isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="py-2 pr-3 font-medium text-slate-900 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedScope(m.monthLabel)}
                              className="text-left hover:text-red-600 hover:underline font-medium"
                            >
                              {m.monthLabel}
                            </button>
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatRM(m.companyActualRM, 2)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                            {formatRM(m.monthlyBenchmarkTargetRM, 0)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                              m.companyAttainPct >= 100
                                ? 'text-emerald-700'
                                : m.companyAttainPct >= 80
                                ? 'text-slate-900'
                                : 'text-red-600'
                            }`}
                          >
                            {m.companyAttainPct.toFixed(1)}%
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap">
                            {m.staffTargetRM > 0 ? formatRM(m.staffTargetRM, 0) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-medium text-slate-800 tabular-nums whitespace-nowrap">
                            {m.staffTargetRM > 0 ? `${m.staffAchievePct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2 pl-3 text-right whitespace-nowrap">
                            <GrowthCell pct={m.yoyPct} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {managementHorizon === 'daily' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="border border-slate-200/80 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    {isBm ? 'Bulan Aktif' : 'Active Target Month'} · {managementOverview.daily.monthLabel}
                  </div>
                  <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                    {formatRM(managementOverview.daily.monthActualRM, 2)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {isBm ? 'Sasaran:' : 'Target:'} {formatRM(managementOverview.daily.monthTargetRM, 0)} ({managementOverview.daily.monthAttainPct.toFixed(1)}%)
                  </div>
                </div>

                <div className="border border-slate-200/80 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    {isBm ? 'Purata Jualan Harian Dicapai' : 'Avg Daily Sales Achieved'}
                  </div>
                  <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                    {formatRM(managementOverview.daily.avgDailyActualRM, 2)} / {isBm ? 'hari' : 'day'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {managementOverview.daily.elapsedWorkingDays} {isBm ? 'hari bekerja berlalu' : 'elapsed working days'}
                  </div>
                </div>

                <div className="border border-slate-200/80 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    {isBm ? 'Sasaran Harian Diperlukan (Syarikat)' : 'Company Daily Pace Needed'}
                  </div>
                  <div className="text-base font-semibold text-red-600 mt-1 tabular-nums">
                    {formatRM(managementOverview.daily.dailyRequiredPaceRM, 2)} / {isBm ? 'hari' : 'day'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {managementOverview.daily.remainingWorkingDays} {isBm ? 'hari bekerja berbaki' : 'working days left'}
                  </div>
                </div>

                <div className="border border-slate-200/80 rounded-lg p-3.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    {isBm ? 'Sasaran Harian Pasukan B2B' : 'B2B Team Daily Quota'}
                  </div>
                  <div className="text-base font-semibold text-slate-900 mt-1 tabular-nums">
                    {formatRM(managementOverview.daily.dealerDailyTargetRM, 2)} / {isBm ? 'hari' : 'day'}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {isBm ? 'Baki sasaran:' : 'Remaining:'} {formatRM(managementOverview.daily.monthRemainingRM, 0)}
                  </div>
                </div>
              </div>

              {managementOverview.daily.dailyRows.length > 0 ? (
                <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200/80 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50/80 sticky top-0">
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="text-left py-2 px-3 font-medium">{isBm ? 'Tarikh' : 'Date'}</th>
                        <th className="text-left py-2 px-3 font-medium">{isBm ? 'Sumber' : 'Source'}</th>
                        <th className="text-right py-2 px-3 font-medium">{isBm ? 'Bil. Rekod' : 'Orders'}</th>
                        <th className="text-right py-2 px-3 font-medium">{isBm ? 'Jualan Harian (RM)' : 'Daily Sales (RM)'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {managementOverview.daily.dailyRows.map((d) => (
                        <tr key={d.date} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-medium text-slate-900 tabular-nums">{d.date}</td>
                          <td className="py-2 px-3 text-slate-600">{d.source}</td>
                          <td className="py-2 px-3 text-right text-slate-700 tabular-nums">{d.orders}</td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums">
                            {formatRM(d.amount, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="border border-slate-200/80 rounded-lg px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs bg-slate-50/50">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>
                      {isBm
                        ? 'Sambung Google Sheet (Data 1 / Data Daily Sales Report HQ) untuk melihat pecahan jualan hari demi hari secara automatik.'
                        : 'Connect your Google Sheet (Data 1 / Data Daily Sales Report HQ) to view automated day-by-day transaction totals.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onConnectLiveSheets}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {isBm ? 'Sambung Google Sheet →' : 'Connect Google Sheet →'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2 (Owner / Management POV): Personal Sales Target Scoreboard — All Staff List (Consolidated Staff & Targets) */}
      {canViewCompanyTargets && (
        <section
          aria-labelledby="all-staff-scoreboard-heading"
          className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>
                  {isBm
                    ? 'Bahagian 2 · Senarai Semua Staf (Staf & Sasaran)'
                    : 'Section 2 · All Staff Personal Sales Target Scoreboard'}
                </span>
              </div>
              <h2 id="all-staff-scoreboard-heading" className="text-base font-semibold text-slate-900 mt-0.5">
                {activeAllStaffTargetPeriod.label} ·{' '}
                <span className="tabular-nums">
                  {formatRM(activeAllStaffTargetPeriod.totalAchievement, 2)} /{' '}
                  {formatRM(activeAllStaffTargetPeriod.totalTarget, 2)} (
                  {activeAllStaffTargetPeriod.totalAchievePct.toFixed(1)}%)
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group">
                <button
                  type="button"
                  onClick={() => setAllStaffSubView('scoreboard')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    allStaffSubView === 'scoreboard'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isBm ? 'Semua Staf & Target' : 'All Staff Scoreboard'}
                </button>
                <button
                  type="button"
                  onClick={() => setAllStaffSubView('matrix')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    allStaffSubView === 'matrix'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isBm ? 'Matriks Jan–Dis' : 'Monthly Matrix'}
                </button>
                <button
                  type="button"
                  onClick={() => setAllStaffSubView('growth')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    allStaffSubView === 'growth'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isBm ? 'Pertumbuhan MoM/YoY' : 'MoM / YoY Growth'}
                </button>
              </div>

              {!isFiltered && (
                <select
                  aria-label={isBm ? 'Pilih tempoh senarai staf' : 'Select staff scoreboard period'}
                  value={effectiveScope}
                  onChange={(e) => setSelectedScope(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
                >
                  <option value="FULL_YEAR">
                    {isBm ? 'Keseluruhan 2026 (Jan–Dis)' : 'Full Year 2026 (Jan–Dec)'}
                  </option>
                  {report.monthlyTargets.map((m) => (
                    <option key={m.monthLabel} value={m.monthLabel}>
                      {m.monthLabel}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {allStaffSubView === 'scoreboard' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2.5 pr-4 font-medium">{isBm ? 'Nama Staf' : 'Staff Name'}</th>
                    <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Sasaran (RM)' : 'Target (RM)'}</th>
                    <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Pencapaian (RM)' : 'Achievement (RM)'}</th>
                    <th className="text-left py-2.5 px-3 font-medium w-40">{isBm ? 'Attainment %' : 'Attainment %'}</th>
                    <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Outstanding (RM)' : 'Outstanding (RM)'}</th>
                    <th className="text-right py-2.5 px-3 font-medium">{isBm ? 'Outst. %' : 'Outst. %'}</th>
                    <th className="text-right py-2.5 pl-3 font-medium">{isBm ? 'Tindakan' : 'Inspect'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeAllStaffTargetPeriod.rows.map((r) => {
                    const barPct = Math.min(Math.max(r.achievePct, 0), 100);
                    const hit = r.achievePct >= 100;
                    const isFocused = selectedStaff === r.staffName;
                    return (
                      <tr
                        key={r.staffName}
                        className={`transition-colors ${
                          isFocused ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                          {r.staffName}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                          {formatRM(r.target, 2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRM(r.achievement, 2)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden min-w-[70px]">
                              <div
                                className={`h-full rounded-full ${hit ? 'bg-emerald-600' : 'bg-slate-900'}`}
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                            <span
                              className={`tabular-nums font-medium w-12 text-right ${
                                hit ? 'text-emerald-700' : 'text-slate-700'
                              }`}
                            >
                              {r.achievePct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right tabular-nums whitespace-nowrap ${
                            r.outstandingRM <= 0 ? 'text-emerald-700 font-medium' : 'text-red-600'
                          }`}
                        >
                          {formatRM(r.outstandingRM, 2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-500 tabular-nums whitespace-nowrap">
                          {r.outstandingPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSelectStaffAndJump(r.staffName)}
                            className="text-xs font-medium text-red-600 hover:underline"
                          >
                            {isBm ? 'Lihat Detail →' : 'View →'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(allStaffSubView === 'matrix' || allStaffSubView === 'growth') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg" role="group">
                  <button
                    type="button"
                    onClick={() => setMatrixDivision('b2b')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      matrixDivision === 'b2b' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Staff B2B
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixDivision('online')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      matrixDivision === 'online' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    B2C Online
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrixDivision('offline')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      matrixDivision === 'offline' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    B2C Offline
                  </button>
                </div>
                {allStaffSubView === 'matrix' && (
                  <span className="text-xs font-semibold text-slate-900 tabular-nums">
                    Total: {formatRM(scopedTrendTotal, 2)}
                  </span>
                )}
              </div>

              {allStaffSubView === 'matrix' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="text-left py-2 pr-2 font-medium whitespace-nowrap">
                          {isBm ? 'Nama Staf' : 'Staff Name'}
                        </th>
                        {report.staffTrends.months.map((m, idx) => (
                          <th
                            key={m}
                            className={`text-right py-2 px-1.5 font-medium ${
                              selectedSet && selectedSet.has(idx) ? 'text-slate-900 bg-slate-50' : ''
                            }`}
                          >
                            {m}
                          </th>
                        ))}
                        <th className="text-right py-2 px-1.5 font-medium whitespace-nowrap">Total (RM)</th>
                        <th className="text-right py-2 pl-1.5 font-medium whitespace-nowrap">Avg (RM)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeMatrixTrend.rows.map((row) => {
                        const indices = dateSummary?.selectedMonthIndices ?? Array.from({ length: 12 }, (_, i) => i);
                        const scopedVals = isFiltered ? indices.map((i) => row.months[i] ?? 0) : row.months;
                        const scopedSum = scopedVals.reduce((s, v) => s + v, 0);
                        const scopedAvg = scopedVals.length > 0 ? scopedSum / scopedVals.length : 0;
                        return (
                          <tr key={row.staffName} className="hover:bg-slate-50/70">
                            <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap max-w-[155px] truncate" title={row.staffName}>
                              {row.staffName}
                            </td>
                            {row.months.map((val, idx) => (
                              <td
                                key={idx}
                                className={`py-2 px-1.5 text-right tabular-nums whitespace-nowrap ${
                                  selectedSet
                                    ? selectedSet.has(idx)
                                      ? 'text-slate-900 font-medium bg-slate-50'
                                      : 'text-slate-400'
                                    : 'text-slate-600'
                                }`}
                              >
                                {val > 0 ? val.toLocaleString('en-MY', { maximumFractionDigits: 0 }) : '0'}
                              </td>
                            ))}
                            <td className="py-2 px-1.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {(isFiltered ? scopedSum : row.totalSales).toLocaleString('en-MY', { maximumFractionDigits: 0 })}
                            </td>
                            <td className="py-2 pl-1.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                              {(isFiltered ? scopedAvg : row.averageSales).toLocaleString('en-MY', { maximumFractionDigits: 0 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 font-semibold text-slate-900 bg-slate-50/50">
                        <td className="py-2.5 pr-2">{activeMatrixTrend.total.staffName}</td>
                        {activeMatrixTrend.total.months.map((val, idx) => (
                          <td
                            key={idx}
                            className={`py-2.5 px-1.5 text-right tabular-nums whitespace-nowrap ${
                              selectedSet && !selectedSet.has(idx) ? 'text-slate-400' : ''
                            }`}
                          >
                            {val.toLocaleString('en-MY', { maximumFractionDigits: 0 })}
                          </td>
                        ))}
                        <td className="py-2.5 px-1.5 text-right tabular-nums whitespace-nowrap">
                          {scopedTrendTotal.toLocaleString('en-MY', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="py-2.5 pl-1.5 text-right tabular-nums whitespace-nowrap">—</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <GrowthComparisonTable rows={currentGrowthRows} isBm={isBm} />
              )}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: Personal Sales Target Scoreboard (Staff Individual Dashboard — Locked to Signed-in Staff when Enabled) */}
      <section ref={personalSectionRef} className="space-y-6">
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-900">
                {canViewCompanyTargets
                  ? isBm
                    ? 'Bahagian 3 · Papan Markah Individu Staf'
                    : 'Section 3 · Personal Sales Target Scoreboard'
                  : isBm
                  ? 'Akaun Log Masuk Gmail Staf'
                  : 'Staff Gmail Session'}
              </span>
              <span aria-hidden="true">·</span>
              {googleUser ? (
                <span className="text-slate-700 font-medium truncate">
                  {googleUser.displayName ? `${googleUser.displayName} (${userEmail})` : userEmail}
                </span>
              ) : (
                <span>
                  {simulatedStaffView
                    ? isBm
                      ? 'Pratonton Mod Staf (Terkunci)'
                      : 'Staff View Preview (Locked)'
                    : isBm
                    ? 'Pratonton Owner (Pilih mana-mana staf)'
                    : 'Owner Preview (Select any staff)'}
                </span>
              )}
              {isStaffLocked && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-red-600">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    {isBm ? 'Akses Nama Sendiri Sahaja' : 'Own Profile Locked'}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              {activePersonalStaffName
                ? isBm
                  ? `Dashboard Sasaran Peribadi: ${activePersonalStaffName}`
                  : `Personal Sales Target Scoreboard: ${activePersonalStaffName}`
                : isBm
                ? 'Sila Log Masuk & Pautkan Gmail Anda'
                : 'Sign In & Link Your Gmail to View Your Scoreboard'}
            </h2>
            {authError && <p className="text-xs text-red-600">{authError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isStaffLocked && (
              <select
                aria-label={isBm ? 'Pilih staf (Personal Scoreboard)' : 'Select staff for scoreboard'}
                value={selectedStaff}
                onChange={(e) => setSelectedStaff(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
              >
                {knownStaff.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label={isBm ? 'Pilih tempoh sasaran' : 'Select target period'}
              value={effectiveScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-900"
            >
              {dateSummary?.isFiltered && (
                <option value="DATE_BAR_RANGE">
                  {isBm ? `Tarikh Pilihan (${dateSummary.rangeLabel})` : `Selected (${dateSummary.rangeLabel})`}
                </option>
              )}
              <option value="FULL_YEAR">
                {isBm ? 'Keseluruhan 2026 (Jan–Dis)' : 'Full Year 2026 (Jan–Dec)'}
              </option>
              {report.monthlyTargets.map((b) => (
                <option key={b.monthLabel} value={b.monthLabel}>
                  {b.monthLabel}
                </option>
              ))}
            </select>

            {googleUser ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBm ? 'Log Keluar' : 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onStaffSignIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isSigningIn
                    ? isBm
                      ? 'Menyambung...'
                      : 'Signing in...'
                    : isBm
                    ? 'Log Masuk Gmail Staf'
                    : 'Staff Gmail Sign In'}
                </span>
              </button>
            )}

            {isHeadOfSales && !simulatedStaffView && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {isBm ? 'Urus Akses Staf →' : 'Manage Access →'}
              </button>
            )}
          </div>
        </div>

        {/* First-Time Staff Self-Linking Card when Gmail email isn't mapped yet */}
        {googleUser && !isHeadOfSales && !matchedStaffForUser && (
          <div className="bg-white border border-slate-200/90 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <UserCheck className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isBm
                    ? 'Pautkan Gmail Anda ke Profil Staf Jualan'
                    : 'Bind Your Gmail to Your Sales Representative Profile'}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {isBm
                    ? `Gmail (${userEmail}) belum dipautkan dalam direktori. Pilih nama anda di bawah sekali sahaja supaya paparan sasaran individu anda terus keluar setiap kali anda log masuk.`
                    : `Your Gmail (${userEmail}) is not mapped yet. Select your name once below so your personal targets load automatically on every sign-in.`}
                </p>
              </div>
            </div>

            <form onSubmit={handleSelfLinkSubmit} className="flex flex-wrap items-center gap-3">
              <select
                aria-label={isBm ? 'Pilih nama staf anda' : 'Select your staff name'}
                value={selfLinkStaff}
                onChange={(e) => setSelfLinkStaff(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-900 min-w-[240px]"
              >
                {knownStaff.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                {isSaving
                  ? isBm
                    ? 'Menyimpan...'
                    : 'Saving...'
                  : isBm
                  ? 'Simpan Pautan Gmail'
                  : 'Save Gmail Link'}
              </button>
              {formFeedback && <span className="text-xs text-emerald-700 font-medium">{formFeedback}</span>}
            </form>
          </div>
        )}

        {/* Personal Target Scoreboard Dashboard */}
        {summary && (
          <>
            {showWidget('personal_target_kpi') && (
              <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {summary.periodLabel}
                      {summary.divisionsActive.length > 0 && (
                        <>
                          {' · '}
                          <span className="text-slate-700 font-medium">
                            {summary.divisionsActive.join(' / ')}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      {isBm
                        ? 'Kad Skor Sasaran Jualan Individu'
                        : 'Personal Sales Target Scoreboard'}
                    </h3>
                  </div>

                  <div className="flex items-center gap-3 text-xs tabular-nums">
                    {summary.teamRank !== null && (
                      <span className="text-slate-600">
                        {isBm ? 'Kedudukan:' : 'Rank:'}{' '}
                        <strong className="text-slate-900">
                          #{summary.teamRank} / {summary.teamTotalRanked}
                        </strong>
                      </span>
                    )}
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`font-semibold ${
                        summary.achievePct >= 100
                          ? 'text-emerald-700'
                          : summary.achievePct >= 80
                          ? 'text-slate-900'
                          : 'text-red-600'
                      }`}
                    >
                      {attainmentLabel}
                    </span>
                  </div>
                </div>

                {/* 5 Easy-to-Read Core Metrics */}
                <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-200 border border-slate-200/80 rounded-xl overflow-hidden">
                  <div className="p-3.5 sm:p-4 bg-white">
                    <div className="text-[11px] font-medium text-slate-500">
                      {isBm ? 'Individual Target (RM)' : 'Individual Target (RM)'}
                    </div>
                    <div className="text-[15px] sm:text-lg xl:text-xl font-semibold text-slate-900 mt-1.5 tabular-nums whitespace-nowrap">
                      {summary.targetRM > 0 ? formatRM(summary.targetRM, 2) : '—'}
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 bg-white border-l border-slate-200 md:border-l-0">
                    <div className="text-[11px] font-medium text-slate-500">
                      {isBm ? 'Achievement (RM)' : 'Achievement (RM)'}
                    </div>
                    <div className="text-[15px] sm:text-lg xl:text-xl font-semibold text-slate-900 mt-1.5 tabular-nums whitespace-nowrap">
                      {formatRM(summary.achievementRM, 2)}
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 bg-white">
                    <div className="text-[11px] font-medium text-slate-500">Attainment (%)</div>
                    <div
                      className={`text-[15px] sm:text-lg xl:text-xl font-semibold mt-1.5 tabular-nums whitespace-nowrap ${
                        summary.achievePct >= 100
                          ? 'text-emerald-700'
                          : summary.achievePct >= 80
                          ? 'text-slate-900'
                          : 'text-red-600'
                      }`}
                    >
                      {summary.targetRM > 0 ? `${summary.achievePct.toFixed(1)}%` : '—'}
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 bg-white border-l border-slate-200 md:border-l-0">
                    <div className="text-[11px] font-medium text-slate-500">
                      {targetExceeded
                        ? isBm
                          ? 'Lebihan Sasaran (RM)'
                          : 'Surplus Above Target'
                        : 'Outstanding (RM)'}
                    </div>
                    <div
                      className={`text-[15px] sm:text-lg xl:text-xl font-semibold mt-1.5 tabular-nums whitespace-nowrap ${
                        targetExceeded ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {summary.targetRM > 0
                        ? targetExceeded
                          ? `+${formatRM(Math.abs(summary.outstandingRM), 2)}`
                          : formatRM(summary.outstandingRM, 2)
                        : '—'}
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 bg-white col-span-2 md:col-span-1">
                    <div className="text-[11px] font-medium text-slate-500">Outstanding (%)</div>
                    <div
                      className={`text-[15px] sm:text-lg xl:text-xl font-semibold mt-1.5 tabular-nums whitespace-nowrap ${
                        targetExceeded ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {summary.targetRM > 0
                        ? summary.outstandingRM <= 0
                          ? '0.0%'
                          : `${summary.outstandingPct.toFixed(1)}%`
                        : '—'}
                    </div>
                  </div>
                </div>

                {showWidget('daily_run_rate') && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 tabular-nums">
                        {isBm ? 'Kemajuan ke Sasaran:' : 'Progress to Target:'}{' '}
                        <strong className="text-slate-900">
                          {formatRM(summary.achievementRM, 0)} / {formatRM(summary.targetRM, 0)}
                        </strong>
                      </span>
                      <span className="text-slate-600 tabular-nums">
                        {summary.outstandingRM > 0 ? (
                          <>
                            {isBm ? 'Sasaran harian diperlukan:' : 'Required daily pace:'}{' '}
                            <strong className="text-red-600">
                              {formatRM(summary.dailyRunRateNeeded, 2)} / {isBm ? 'hari' : 'day'}
                            </strong>{' '}
                            ({remainingDays} {isBm ? 'hari bekerja' : 'working days'})
                          </>
                        ) : (
                          <span className="text-emerald-700 font-medium">
                            {isBm ? 'Sasaran tempoh ini telah dicapai sepenuhnya' : 'Target for this period achieved'}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          summary.achievePct >= 100 ? 'bg-emerald-600' : 'bg-slate-900'
                        }`}
                        style={{ width: `${clampedAttainBar}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Personal YTD Summary + Monthly Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
                <div>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>{isBm ? 'Kumulatif Tahun Semasa' : 'Year-to-Date Personal Summary'}</span>
                  </div>
                  <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {formatRM(summary.ytdSalesRM, 2)}
                  </div>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Sales Dealer (B2B) 2026</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRM(summary.ytdB2BSales, 2)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Sales Online (B2C) 2026</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRM(summary.ytdOnlineSales, 2)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Sales Offline (B2C) 2026</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRM(summary.ytdOfflineSales, 2)}
                    </span>
                  </div>
                  {showWidget('workshop_appointments') && (
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">
                        {isBm ? 'Appointment Bengkel HQ' : 'HQ Workshop Appointments'}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {summary.appointmentVisitsCount} {isBm ? 'pelanggan' : 'visits'}
                      </span>
                    </div>
                  )}
                </div>

                {showWidget('workshop_appointments') && summary.retailConversion && (
                  <div className="pt-2 border-t border-slate-200 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900">
                      {isBm ? 'Kadar Penukaran Retail Offline' : 'Offline Retail Conversion'}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Total Leads / Conversion</span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {summary.retailConversion.totalLeads} / {summary.retailConversion.totalConversion}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">CR % / AOV</span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {summary.retailConversion.crPct.toFixed(1)}% · {formatRM(summary.retailConversion.aovRM, 2)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {showWidget('monthly_actual_vs_target') && (
                <div className="lg:col-span-2 bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {isBm
                        ? 'Trend Bulanan 2026: Pencapaian vs Sasaran'
                        : '2026 Monthly Actual vs Target'}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isBm
                        ? 'Jejak konsistensi pencapaian bulanan dari Januari hingga Disember 2026'
                        : 'Track monthly target attainment consistency from January to December 2026'}
                    </p>
                  </div>
                  <StaffMonthlyPerformanceChart series={summary.monthlySeries} isBm={isBm} />
                </div>
              )}
            </div>

            {/* Assigned B2B Dealer Accounts */}
            {showWidget('assigned_b2b_accounts') &&
              (summary.activeAccounts.length > 0 || summary.dormantAccounts.length > 0) && (
                <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {isBm
                        ? 'Senarai Akaun Dealer Di Bawah Seliaan Anda'
                        : 'Assigned Dealer Accounts & Follow-Up Priority'}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {summary.activeAccounts.length} {isBm ? 'akaun aktif bulan ini' : 'active this month'} ·{' '}
                      <span className="text-red-600 font-medium">
                        {summary.dormantAccounts.length}{' '}
                        {isBm
                          ? 'akaun belum ada tempahan bulan ini (Keutamaan Follow-Up)'
                          : 'zero-order accounts to follow up'}
                      </span>
                    </p>
                  </div>

                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="text-left py-2 pr-3 font-medium">{isBm ? 'Akaun' : 'Account'}</th>
                          <th className="text-left py-2 px-3 font-medium">{isBm ? 'Segmen' : 'Segment'}</th>
                          <th className="text-right py-2 px-3 font-medium">{isBm ? 'Bulan Semasa' : 'Current'}</th>
                          <th className="text-right py-2 px-3 font-medium">{isBm ? 'Bulan Lepas' : 'Last Month'}</th>
                          <th className="text-right py-2 pl-3 font-medium">MoM %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...summary.dormantAccounts.slice(0, 12), ...summary.activeAccounts.slice(0, 15)].map(
                          (acc) => (
                            <tr key={acc.name} className="hover:bg-slate-50/70">
                              <td className="py-2 pr-3 font-medium text-slate-900">
                                {acc.name}
                                {acc.currentSales === 0 && (
                                  <span className="ml-2 text-[11px] font-medium text-red-600">
                                    · {isBm ? 'Perlu Follow-Up' : 'Follow-Up'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{acc.segment}</td>
                              <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums">
                                {formatRM(acc.currentSales, 2)}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-600 tabular-nums">
                                {formatRM(acc.lastMonthSales, 2)}
                              </td>
                              <td className="py-2 pl-3 text-right">
                                <GrowthCell pct={acc.momPct} />
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
          </>
        )}
      </section>
    </div>
  );
}

import { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import type { Language, SalesAnalyticsResult, TargetConfig } from '../types/sales';
import { formatRM } from '../utils/i18n';

interface TeamBranchesViewProps {
  analytics: SalesAnalyticsResult;
  targets: TargetConfig;
  lang: Language;
  onUpdateTargets: (next: TargetConfig) => void;
}

export function TeamBranchesView({
  analytics,
  targets,
  lang,
  onUpdateTargets,
}: TeamBranchesViewProps) {
  const [editingTargets, setEditingTargets] = useState(false);
  const [draftMonthly, setDraftMonthly] = useState(String(targets.monthlyTarget));
  const [draftBranches, setDraftBranches] = useState<Record<string, string>>({});
  const [draftStaff, setDraftStaff] = useState<Record<string, string>>({});

  const startEditing = () => {
    setDraftMonthly(String(targets.monthlyTarget));
    const bInit: Record<string, string> = {};
    for (const b of analytics.byBranch) {
      bInit[b.name] = String(targets.branchTargets[b.name] ?? Math.round(b.revenue));
    }
    const sInit: Record<string, string> = {};
    for (const s of analytics.bySalesperson) {
      sInit[s.name] = String(targets.salespersonTargets[s.name] ?? Math.round(s.revenue));
    }
    setDraftBranches(bInit);
    setDraftStaff(sInit);
    setEditingTargets(true);
  };

  const saveTargets = () => {
    const monthly = Math.max(Number(draftMonthly) || targets.monthlyTarget, 0);
    const branchTargets: Record<string, number> = { ...targets.branchTargets };
    for (const [k, v] of Object.entries(draftBranches)) {
      const parsed = Number(v);
      if (Number.isFinite(parsed) && parsed >= 0) branchTargets[k] = parsed;
    }
    const salespersonTargets: Record<string, number> = { ...targets.salespersonTargets };
    for (const [k, v] of Object.entries(draftStaff)) {
      const parsed = Number(v);
      if (Number.isFinite(parsed) && parsed >= 0) salespersonTargets[k] = parsed;
    }
    onUpdateTargets({
      monthlyTarget: monthly,
      branchTargets,
      salespersonTargets,
    });
    setEditingTargets(false);
  };

  return (
    <div className="space-y-6">
      {/* Target Controls Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {lang === 'bm' ? 'Sasaran Jualan Bulanan & Cawangan' : 'Monthly Quota & Target Configuration'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Company monthly baseline:{' '}
            <span className="font-mono font-semibold text-slate-800">
              {formatRM(targets.monthlyTarget, 0)}
            </span>
          </p>
        </div>
        {!editingTargets ? (
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'bm' ? 'Ubah Sasaran' : 'Edit Targets'}</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-600 flex items-center gap-2">
              <span>Monthly Target (RM):</span>
              <input
                type="number"
                min={0}
                value={draftMonthly}
                onChange={(e) => setDraftMonthly(e.target.value)}
                className="w-32 px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </label>
            <button
              type="button"
              onClick={saveTargets}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Targets</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingTargets(false)}
              className="px-3 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Branch Breakdown */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-4">
          {lang === 'bm' ? 'Prestasi Mengikut Cawangan' : 'Branch & Outlet Performance'}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                <th className="text-left py-2.5 pr-3">Branch / Outlet</th>
                <th className="text-right py-2.5 px-3">Orders</th>
                <th className="text-right py-2.5 px-3">Units</th>
                <th className="text-right py-2.5 px-3">AOV</th>
                <th className="text-right py-2.5 px-3">Actual Sales</th>
                <th className="text-right py-2.5 px-3">Monthly Quota</th>
                <th className="text-right py-2.5 pl-3">Attainment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.byBranch.map((b) => (
                <tr key={b.name} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3 font-medium text-slate-900">{b.name}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{b.orders}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{b.units}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatRM(b.avgOrderValue, 0)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatRM(b.revenue, 0)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {editingTargets ? (
                      <input
                        type="number"
                        min={0}
                        aria-label={`Monthly quota for ${b.name}`}
                        value={draftBranches[b.name] ?? ''}
                        onChange={(e) =>
                          setDraftBranches((prev) => ({ ...prev, [b.name]: e.target.value }))
                        }
                        className="w-28 px-2 py-1 text-right text-xs font-mono border border-slate-300 rounded focus:outline-none focus:border-red-600"
                      />
                    ) : b.target > 0 ? (
                      formatRM(b.target, 0)
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums">
                    {b.attainmentPct !== null ? (
                      <span
                        className={`font-semibold ${
                          b.attainmentPct >= 100
                            ? 'text-emerald-700'
                            : b.attainmentPct >= 75
                            ? 'text-slate-800'
                            : 'text-amber-700'
                        }`}
                      >
                        {b.attainmentPct.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Salesperson Leaderboard */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-900 mb-4">
          {lang === 'bm' ? 'Prestasi Jurujual / Penasihat Jualan' : 'Sales Advisor & Staff Performance'}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
                <th className="text-left py-2.5 pr-3">Rank & Advisor</th>
                <th className="text-left py-2.5 px-3">Primary Branch</th>
                <th className="text-right py-2.5 px-3">Orders</th>
                <th className="text-right py-2.5 px-3">Units</th>
                <th className="text-right py-2.5 px-3">Sales (RM)</th>
                <th className="text-right py-2.5 px-3">Cancel Rate</th>
                <th className="text-right py-2.5 px-3">Target</th>
                <th className="text-right py-2.5 pl-3">Attainment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.bySalesperson.map((rep, idx) => (
                <tr key={rep.name} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3 font-medium text-slate-900">
                    <span className="inline-block w-6 font-mono text-xs text-slate-400">#{idx + 1}</span>
                    {rep.name}
                  </td>
                  <td className="py-3 px-3 text-slate-600 text-xs">{rep.primaryBranch}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{rep.orders}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{rep.units}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatRM(rep.revenue, 0)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {rep.cancelRatePct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {editingTargets ? (
                      <input
                        type="number"
                        min={0}
                        aria-label={`Monthly quota for ${rep.name}`}
                        value={draftStaff[rep.name] ?? ''}
                        onChange={(e) =>
                          setDraftStaff((prev) => ({ ...prev, [rep.name]: e.target.value }))
                        }
                        className="w-28 px-2 py-1 text-right text-xs font-mono border border-slate-300 rounded focus:outline-none focus:border-red-600"
                      />
                    ) : rep.target > 0 ? (
                      formatRM(rep.target, 0)
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums">
                    {rep.attainmentPct !== null ? (
                      <span
                        className={`font-semibold ${
                          rep.attainmentPct >= 100
                            ? 'text-emerald-700'
                            : rep.attainmentPct >= 75
                            ? 'text-slate-800'
                            : 'text-amber-700'
                        }`}
                      >
                        {rep.attainmentPct.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

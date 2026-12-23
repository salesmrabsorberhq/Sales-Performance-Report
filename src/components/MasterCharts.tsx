import { useState } from 'react';
import type { MonthlyAmountRow, MonthlySeriesRow } from '../types/masterReport';
import type { Annual2026DivisionMonthly, StaffMonthlyTargetPoint } from '../types/staffAuth';
import { formatCompactRM, formatRM } from '../utils/i18n';

interface YearComparisonChartProps {
  monthly2026: MonthlyAmountRow[];
  monthly2025: MonthlyAmountRow[];
  label2026?: string;
  label2025?: string;
  activeMonthIndices?: number[];
}

export function YearComparisonChart({
  monthly2026,
  monthly2025,
  label2026 = '2026',
  label2025 = '2025',
  activeMonthIndices,
}: YearComparisonChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const activeSet = activeMonthIndices ? new Set(activeMonthIndices) : null;

  const count = Math.max(monthly2026.length, monthly2025.length);
  if (count === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400">
        No monthly trend data
      </div>
    );
  }

  const width = 760;
  const height = 276;
  const padLeft = 72;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allVals = [
    ...monthly2026.map((m) => m.amount),
    ...monthly2025.map((m) => m.amount),
  ];
  const rawMax = Math.max(...allVals, 1);
  const niceStep = rawMax > 2_000_000 ? 500_000 : rawMax > 500_000 ? 250_000 : 100_000;
  const yMax = Math.ceil(rawMax / niceStep) * niceStep || 1;

  const slotW = plotW / count;
  const barW = Math.min(18, slotW * 0.34);
  const barGap = 4;

  const ticks = 4;
  const yTicks = Array.from({ length: ticks + 1 }, (_, idx) => (yMax / ticks) * idx);

  const active2026 = hoveredIdx !== null ? monthly2026[hoveredIdx] : null;
  const active2025 = hoveredIdx !== null ? monthly2025[hoveredIdx] : null;
  const activeYoY =
    active2026 && active2025 && active2025.amount > 0
      ? ((active2026.amount - active2025.amount) / active2025.amount) * 100
      : null;

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-5">
          <span className="inline-flex items-center gap-2 text-slate-800 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
            {label2026}
          </span>
          <span className="inline-flex items-center gap-2 text-slate-500 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" aria-hidden="true" />
            {label2025}
          </span>
        </div>

        <div className="text-slate-600 tabular-nums min-h-[18px]">
          {active2026 ? (
            <span className="inline-flex flex-wrap items-center gap-3">
              <span className="font-semibold text-slate-900">{active2026.shortMonth}</span>
              <span>
                2026: <strong className="text-slate-900">{formatRM(active2026.amount, 0)}</strong>
              </span>
              {active2025 && (
                <span>
                  2025: <strong className="text-slate-700">{formatRM(active2025.amount, 0)}</strong>
                </span>
              )}
              {activeYoY !== null && (
                <span className={activeYoY >= 0 ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                  {activeYoY >= 0 ? '+' : ''}
                  {activeYoY.toFixed(1)}% YoY
                </span>
              )}
            </span>
          ) : (
            <span className="text-slate-400">Hover or tap a month to inspect 2026 vs 2025</span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[560px]"
          role="img"
          aria-label="Monthly sales comparison 2026 vs 2025"
        >
          {yTicks.map((val) => {
            const y = padTop + plotH - (val / yMax) * plotH;
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] tabular-nums"
                >
                  {formatCompactRM(val)}
                </text>
              </g>
            );
          })}

          {Array.from({ length: count }, (_, i) => {
            const m26 = monthly2026[i];
            const m25 = monthly2025[i];
            const v26 = m26?.amount ?? 0;
            const v25 = m25?.amount ?? 0;
            const center = padLeft + slotW * i + slotW / 2;
            const h25 = (v25 / yMax) * plotH;
            const h26 = (v26 / yMax) * plotH;
            const isHovered = hoveredIdx === i;
            const isInRange = activeSet === null || activeSet.has(i);
            const barOpacity = isInRange || isHovered ? 1 : 0.25;

            return (
              <g
                key={m26?.month ?? i}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
                opacity={barOpacity}
              >
                <rect
                  x={padLeft + slotW * i}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill={isHovered ? '#f8fafc' : 'transparent'}
                />
                {/* 2025 Bar */}
                <rect
                  x={center - barW - barGap / 2}
                  y={padTop + plotH - h25}
                  width={barW}
                  height={Math.max(h25, 1)}
                  rx={2.5}
                  fill={isHovered ? '#94a3b8' : '#cbd5e1'}
                />
                {/* 2026 Bar */}
                <rect
                  x={center + barGap / 2}
                  y={padTop + plotH - h26}
                  width={barW}
                  height={Math.max(h26, 1)}
                  rx={2.5}
                  fill={isHovered ? '#dc2626' : '#0f172a'}
                />
                <text
                  x={center}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isHovered || (activeSet && isInRange) ? 'fill-slate-900' : 'fill-slate-500'
                  }`}
                >
                  {m26?.shortMonth ?? m25?.shortMonth ?? ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface MultiSeriesLineChartProps {
  series: MonthlySeriesRow[];
  months: string[];
  formatValue: (v: number) => string;
  formatAxis: (v: number) => string;
}

const SERIES_COLORS = ['#0f172a', '#dc2626', '#2563eb', '#059669'];

export function MultiSeriesLineChart({
  series,
  months,
  formatValue,
  formatAxis,
}: MultiSeriesLineChartProps) {
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        No monthly series data
      </div>
    );
  }

  const width = 760;
  const height = 250;
  const padLeft = 68;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allVals = series.flatMap((s) => s.months);
  const rawMax = Math.max(...allVals, 1);
  const yMax = rawMax * 1.12;

  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];
  const xStep = months.length > 1 ? plotW / (months.length - 1) : plotW;

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {series.map((s, idx) => (
            <span key={s.name} className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                aria-hidden="true"
              />
              {s.name}
            </span>
          ))}
        </div>
        {hoveredMonth !== null && (
          <div className="text-slate-700 tabular-nums flex flex-wrap items-center gap-3">
            <strong className="text-slate-900">{months[hoveredMonth]}</strong>
            {series.map((s, idx) => (
              <span key={s.name}>
                <span style={{ color: SERIES_COLORS[idx % SERIES_COLORS.length] }} className="font-medium">
                  {s.name}:
                </span>{' '}
                <span className="font-semibold">{formatValue(s.months[hoveredMonth] ?? 0)}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[540px]">
          {yTicks.map((val, idx) => {
            const y = padTop + plotH - (val / yMax) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] tabular-nums"
                >
                  {formatAxis(val)}
                </text>
              </g>
            );
          })}

          {series.map((s, idx) => {
            const color = SERIES_COLORS[idx % SERIES_COLORS.length];
            const pts = months.map((_, mIdx) => {
              const x = padLeft + xStep * mIdx;
              const y = padTop + plotH - ((s.months[mIdx] ?? 0) / yMax) * plotH;
              return `${x},${y}`;
            });
            return (
              <g key={s.name}>
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pts.join(' ')}
                />
                {months.map((_, mIdx) => {
                  const x = padLeft + xStep * mIdx;
                  const y = padTop + plotH - ((s.months[mIdx] ?? 0) / yMax) * plotH;
                  return (
                    <circle
                      key={mIdx}
                      cx={x}
                      cy={y}
                      r={hoveredMonth === mIdx ? 4 : 2.5}
                      fill={color}
                    />
                  );
                })}
              </g>
            );
          })}

          {months.map((m, mIdx) => {
            const x = padLeft + xStep * mIdx;
            return (
              <g
                key={m}
                onMouseEnter={() => setHoveredMonth(mIdx)}
                onMouseLeave={() => setHoveredMonth(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x - xStep / 2}
                  y={padTop}
                  width={xStep}
                  height={plotH}
                  fill="transparent"
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    hoveredMonth === mIdx ? 'fill-slate-900' : 'fill-slate-500'
                  }`}
                >
                  {m}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function DivisionMonthlyStackedChart({
  data,
  isBm = false,
}: {
  data: Annual2026DivisionMonthly[];
  isBm?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        {isBm ? 'Tiada data bulanan bahagian' : 'No monthly division data'}
      </div>
    );
  }

  const width = 760;
  const height = 258;
  const padLeft = 72;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const totals = data.map((d) => Math.max(d.total, d.b2b + d.b2cOnline + d.b2cOffline));
  const rawMax = Math.max(...totals, 1);
  const niceStep = rawMax > 2_000_000 ? 500_000 : 250_000;
  const yMax = Math.ceil(rawMax / niceStep) * niceStep || 1;
  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];

  const slotW = plotW / data.length;
  const barW = Math.min(28, slotW * 0.54);
  const active = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
            Dealer (B2B)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" aria-hidden="true" />
            Online (B2C)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" aria-hidden="true" />
            Offline (B2C)
          </span>
        </div>

        <div className="text-slate-600 tabular-nums min-h-[18px]">
          {active ? (
            <span className="inline-flex flex-wrap items-center gap-3">
              <strong className="text-slate-900">{active.shortMonth} 2026</strong>
              <span>
                B2B: <strong className="text-slate-900">{formatRM(active.b2b, 0)}</strong>
              </span>
              <span>
                Online: <strong className="text-blue-700">{formatRM(active.b2cOnline, 0)}</strong>
              </span>
              <span>
                Offline: <strong className="text-red-600">{formatRM(active.b2cOffline, 0)}</strong>
              </span>
            </span>
          ) : (
            <span className="text-slate-400">
              {isBm ? 'Sentuh bulan untuk pecahannya' : 'Hover a month to inspect division mix'}
            </span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[540px]"
          role="img"
          aria-label={isBm ? 'Campuran jualan bulanan 2026 mengikut bahagian' : '2026 monthly sales mix by division'}
        >
          {yTicks.map((val, idx) => {
            const y = padTop + plotH - (val / yMax) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] tabular-nums"
                >
                  {formatCompactRM(val)}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const x = padLeft + slotW * i + (slotW - barW) / 2;
            const hB2b = (d.b2b / yMax) * plotH;
            const hOnline = (d.b2cOnline / yMax) * plotH;
            const hOffline = (d.b2cOffline / yMax) * plotH;

            const yB2b = padTop + plotH - hB2b;
            const yOnline = yB2b - hOnline;
            const yOffline = yOnline - hOffline;
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={d.shortMonth}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
                opacity={hoveredIdx === null || isHovered ? 1 : 0.65}
              >
                <rect
                  x={padLeft + slotW * i}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill={isHovered ? '#f8fafc' : 'transparent'}
                />
                <rect
                  x={x}
                  y={yB2b}
                  width={barW}
                  height={Math.max(hB2b, 0)}
                  fill="#0f172a"
                />
                <rect
                  x={x}
                  y={yOnline}
                  width={barW}
                  height={Math.max(hOnline, 0)}
                  fill="#2563eb"
                />
                <rect
                  x={x}
                  y={yOffline}
                  width={barW}
                  height={Math.max(hOffline, 0)}
                  rx={2}
                  fill="#dc2626"
                />
                <text
                  x={padLeft + slotW * i + slotW / 2}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isHovered ? 'fill-slate-900' : 'fill-slate-500'
                  }`}
                >
                  {d.shortMonth}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function StaffMonthlyPerformanceChart({
  series,
  isBm = false,
}: {
  series: StaffMonthlyTargetPoint[];
  isBm?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-sm text-slate-400">
        {isBm ? 'Tiada rekod sasaran bulanan' : 'No monthly target history'}
      </div>
    );
  }

  const width = 760;
  const height = 248;
  const padLeft = 68;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(...series.flatMap((s) => [s.sales, s.target]), 1);
  const niceStep = rawMax > 200_000 ? 50_000 : rawMax > 50_000 ? 25_000 : 10_000;
  const yMax = Math.ceil(rawMax / niceStep) * niceStep || 1;
  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];

  const slotW = plotW / series.length;
  const targetW = Math.min(30, slotW * 0.62);
  const actualW = Math.min(18, slotW * 0.36);
  const active = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
            {isBm ? 'Pencapaian (RM)' : 'Actual Sales'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" aria-hidden="true" />
            {isBm ? 'Capai / Melepasi Sasaran' : 'Target Met'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" aria-hidden="true" />
            {isBm ? 'Sasaran (RM)' : 'Monthly Target'}
          </span>
        </div>

        <div className="text-slate-600 tabular-nums min-h-[18px]">
          {active ? (
            <span className="inline-flex flex-wrap items-center gap-3">
              <strong className="text-slate-900">{active.monthLabel}</strong>
              <span>
                {isBm ? 'Jualan:' : 'Actual:'}{' '}
                <strong className="text-slate-900">{formatRM(active.sales, 0)}</strong>
              </span>
              <span>
                {isBm ? 'Sasaran:' : 'Target:'}{' '}
                <strong className="text-slate-700">{formatRM(active.target, 0)}</strong>
              </span>
              {active.achievePct !== null && (
                <span className={active.achievePct >= 100 ? 'text-emerald-700 font-semibold' : 'text-red-600 font-semibold'}>
                  {active.achievePct.toFixed(1)}%
                </span>
              )}
            </span>
          ) : (
            <span className="text-slate-400">
              {isBm ? 'Sentuh bulan untuk banding jualan vs sasaran' : 'Hover a month to inspect sales vs target'}
            </span>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[540px]"
          role="img"
          aria-label={isBm ? 'Prestasi jualan bulanan berbanding sasaran individu' : 'Individual monthly sales vs target'}
        >
          {yTicks.map((val, idx) => {
            const y = padTop + plotH - (val / yMax) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] tabular-nums"
                >
                  {formatCompactRM(val)}
                </text>
              </g>
            );
          })}

          {series.map((s, i) => {
            const center = padLeft + slotW * i + slotW / 2;
            const hTarget = (s.target / yMax) * plotH;
            const hActual = (s.sales / yMax) * plotH;
            const targetMet = s.target > 0 && s.sales >= s.target;
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={s.shortMonth}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + slotW * i}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill={isHovered ? '#f8fafc' : 'transparent'}
                />
                {s.target > 0 && (
                  <rect
                    x={center - targetW / 2}
                    y={padTop + plotH - hTarget}
                    width={targetW}
                    height={Math.max(hTarget, 1)}
                    rx={2.5}
                    fill="#e2e8f0"
                  />
                )}
                <rect
                  x={center - actualW / 2}
                  y={padTop + plotH - hActual}
                  width={actualW}
                  height={Math.max(hActual, 1)}
                  rx={2.5}
                  fill={isHovered ? '#dc2626' : targetMet ? '#059669' : '#0f172a'}
                />
                <text
                  x={center}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isHovered ? 'fill-slate-900' : 'fill-slate-500'
                  }`}
                >
                  {s.shortMonth}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}


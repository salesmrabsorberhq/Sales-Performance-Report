import { useState } from 'react';
import type { GroupBreakdown, TimeSeriesPoint } from '../types/sales';
import { formatCompactRM, formatRM } from '../utils/i18n';

interface RevenueTrendChartProps {
  data: TimeSeriesPoint[];
  granularity: 'day' | 'month' | 'year';
}

export function RevenueTrendChart({ data, granularity }: RevenueTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-500">
        No time-series data for the selected filter.
      </div>
    );
  }

  const width = 760;
  const height = 270;
  const padLeft = 72;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const innerPad = data.length <= 4 ? 54 : 28;
  const usableW = Math.max(plotW - innerPad * 2, 40);

  const maxVal = Math.max(
    ...data.map((d) => Math.max(d.revenue, granularity === 'month' ? d.target : 0)),
    100
  );
  const yCeiling = maxVal * 1.15;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    value: yCeiling * ratio,
    y: padTop + plotH - plotH * ratio,
  }));

  const stepX = data.length > 1 ? usableW / (data.length - 1) : usableW / 2;
  const getX = (idx: number) =>
    data.length > 1 ? padLeft + innerPad + idx * stepX : padLeft + plotW / 2;
  const getY = (val: number) => padTop + plotH - (Math.max(val, 0) / yCeiling) * plotH;

  const barWidth = Math.min(40, Math.max(10, (usableW / Math.max(data.length, 1)) * 0.42));

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-slate-900 inline-block" aria-hidden="true" />
            <span>Sales Revenue</span>
          </span>
          {granularity === 'month' && data.some((d) => d.target > 0) && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t border-dashed border-amber-600 inline-block" aria-hidden="true" />
              <span>Monthly Target</span>
            </span>
          )}
        </div>
        {hovered && (
          <div className="font-mono text-xs text-slate-800 tabular-nums bg-slate-100 px-2.5 py-1 rounded">
            {hovered.label}: {formatRM(hovered.revenue, 2)}
            {` · ${hovered.orders} ord / ${hovered.units} units`}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Sales revenue trend chart"
      >
        {/* Horizontal Gridlines */}
        {yTicks.map((tick, i) => (
          <g key={i}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={tick.y}
              y2={tick.y}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={padLeft - 10}
              y={tick.y + 4}
              textAnchor="end"
              className="fill-slate-500 text-[11px] font-mono tabular-nums"
            >
              {formatCompactRM(tick.value)}
            </text>
          </g>
        ))}

        {/* Monthly target dashed line */}
        {granularity === 'month' && data[0]?.target > 0 && (
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={getY(data[0].target)}
            y2={getY(data[0].target)}
            stroke="#d97706"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        )}

        {/* Revenue Bars */}
        {data.map((d, idx) => {
          const cx = getX(idx);
          const barTop = getY(d.revenue);
          const barH = Math.max(padTop + plotH - barTop, 2);
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={d.key}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={cx - barWidth / 2}
                y={barTop}
                width={barWidth}
                height={barH}
                rx={3}
                fill={isHovered ? '#dc2626' : '#0f172a'}
                opacity={isHovered ? 1 : 0.88}
              />
              {/* Invisible wider hit zone for easy hovering */}
              <rect
                x={cx - Math.max(barWidth, 24) / 2}
                y={padTop}
                width={Math.max(barWidth, 24)}
                height={plotH}
                fill="transparent"
              />
              {/* X-axis labels (thin out if many days) */}
              {(data.length <= 12 || idx % Math.ceil(data.length / 10) === 0 || idx === data.length - 1) && (
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className="fill-slate-500 text-[11px] font-mono"
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}

      </svg>
    </div>
  );
}

interface HorizontalBarListProps {
  items: GroupBreakdown[];
  emptyText: string;
  accentColor?: 'slate' | 'red';
  onSelect?: (name: string) => void;
  activeName?: string;
}

export function HorizontalBarList({
  items,
  emptyText,
  accentColor = 'slate',
  onSelect,
  activeName,
}: HorizontalBarListProps) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500 py-6 text-center">{emptyText}</p>;
  }

  const maxRev = Math.max(...items.map((i) => i.revenue), 1);

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const widthPct = Math.max((item.revenue / maxRev) * 100, 3);
        const isActive = activeName === item.name;
        return (
          <div key={item.name} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              {onSelect ? (
                <button
                  type="button"
                  onClick={() => onSelect(isActive ? 'all' : item.name)}
                  className={`font-medium text-left truncate hover:text-red-600 transition-colors focus-visible:outline-2 focus-visible:outline-red-600 rounded ${
                    isActive ? 'text-red-600' : 'text-slate-800'
                  }`}
                >
                  {item.name}
                </button>
              ) : (
                <span className="font-medium text-slate-800 truncate">{item.name}</span>
              )}
              <div className="flex items-baseline gap-2.5 shrink-0 font-mono tabular-nums text-xs">
                <span className="font-semibold text-slate-900">{formatRM(item.revenue, 0)}</span>
                <span className="text-slate-500 w-11 text-right">{item.sharePct.toFixed(1)}%</span>
              </div>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  isActive || accentColor === 'red' ? 'bg-red-600' : 'bg-slate-800'
                }`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {item.orders} {item.orders === 1 ? 'order' : 'orders'} · {item.units}{' '}
                {item.units === 1 ? 'unit' : 'units'}
              </span>
              <span className="font-mono tabular-nums">AOV {formatRM(item.avgOrderValue, 0)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

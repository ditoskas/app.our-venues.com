"use client";

import { useRef, useState } from "react";
import type { StackedBarDatum, StackedBarSeries } from "./StackedBarChart";

// Horizontal stacked bars — one row per category, longest first — for
// comparing amounts across many named categories whose labels are too long
// for a column chart's x-axis (service names). Same marks as StackedBarChart
// (dataviz skill): thin bars, 2px surface gap between segments, 4px rounded
// data end, recessive grid/axis in the text tokens, value at the bar end,
// per-row hover/focus tooltip. The caller passes the legend-worthy series
// (always the same fixed colors) and the rows already sorted.

const BAR_HEIGHT = 14;
const SEGMENT_GAP = 2;

export default function HorizontalBarChart({
  data,
  series,
  formatValue,
  totalLabel,
  emptyLabel,
  ariaLabel,
}: {
  data: StackedBarDatum[];
  series: StackedBarSeries[];
  formatValue: (value: number) => string;
  totalLabel: string;
  emptyLabel: string;
  ariaLabel: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<{ index: number; x: number; y: number } | null>(null);

  const totals = data.map((d) => series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0));
  const max = Math.max(0, ...totals);

  if (max === 0) {
    return <div className="flex h-40 items-center justify-center text-sm text-muted">{emptyLabel}</div>;
  }

  const showTooltip = (index: number, el: HTMLElement) => {
    const box = containerRef.current?.getBoundingClientRect();
    const row = el.getBoundingClientRect();
    if (!box) return;
    setTooltip({ index, x: row.left + row.width / 2 - box.left, y: row.top - box.top });
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4">
        {series.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-xs text-muted">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </div>
        ))}
      </div>

      <div ref={containerRef} className="relative" role="list" aria-label={ariaLabel}>
        {data.map((d, i) => {
          const total = totals[i];
          const visible = series.filter((s) => (d.values[s.key] ?? 0) > 0);
          return (
            <div
              key={d.label}
              role="listitem"
              tabIndex={0}
              aria-label={`${d.label}: ${formatValue(total)}`}
              onMouseEnter={(e) => showTooltip(i, e.currentTarget)}
              onMouseLeave={() => setTooltip(null)}
              onFocus={(e) => showTooltip(i, e.currentTarget)}
              onBlur={() => setTooltip(null)}
              className="grid grid-cols-1 gap-1 rounded-md px-1 py-1.5 outline-none hover:bg-accent-soft/25 focus-visible:bg-accent-soft/40 sm:grid-cols-[minmax(0,13rem)_1fr] sm:items-center sm:gap-3"
            >
              <span className="truncate text-xs text-foreground" title={d.label}>
                {d.label}
              </span>
              <div className="flex items-center gap-2">
                {/* Bar width is the row total's share of the largest total. */}
                <div className="flex min-w-0" style={{ width: `${(total / max) * 100}%`, gap: SEGMENT_GAP }}>
                  {visible.map((s, segIndex) => (
                    <span
                      key={s.key}
                      className="block"
                      style={{
                        flexGrow: d.values[s.key],
                        flexBasis: 0,
                        minWidth: 2,
                        height: BAR_HEIGHT,
                        backgroundColor: s.color,
                        borderRadius: segIndex === visible.length - 1 ? "0 4px 4px 0" : 0,
                      }}
                    />
                  ))}
                </div>
                <span className="shrink-0 text-xs text-foreground tabular-nums">{formatValue(total)}</span>
              </div>
            </div>
          );
        })}

        {tooltip && (
          <div
            className="pointer-events-none absolute z-10 w-52 -translate-x-1/2 -translate-y-full rounded-md border border-border bg-surface px-3 py-2 text-xs shadow-md"
            style={{ left: tooltip.x, top: tooltip.y - 4 }}
          >
            <div className="mb-1 font-medium text-foreground">{data[tooltip.index].label}</div>
            {series.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-4 text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
                <span className="text-foreground tabular-nums">
                  {formatValue(data[tooltip.index].values[s.key] ?? 0)}
                </span>
              </div>
            ))}
            <div className="mt-1 flex items-center justify-between gap-4 border-t border-border pt-1 font-medium text-foreground">
              <span>{totalLabel}</span>
              <span className="tabular-nums">{formatValue(totals[tooltip.index])}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

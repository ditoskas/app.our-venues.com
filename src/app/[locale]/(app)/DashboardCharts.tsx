"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { CelebrationType } from "@/lib/celebrations";
import StackedBarChart, { type StackedBarDatum, type StackedBarSeries } from "./StackedBarChart";
import HorizontalBarChart from "./HorizontalBarChart";

// Dashboard charts (Root / Professional), recovered from the 2026-08
// snapshot: income and number of celebrations per month of the chosen year,
// stacked by type, by celebration date. CLAUDE.md "Dashboard charts".
export interface DashboardChartCelebration {
  type: CelebrationType;
  price: number;
  celebrationDate: string;
}

// One service picked in a celebration's Cost analysis, at its agreed price.
export interface DashboardServiceItem {
  label: string;
  type: CelebrationType;
  price: number;
  celebrationDate: string;
}

const CELEBRATION_TYPES: CelebrationType[] = ["Marriage", "Christening"];

// Year of a celebration in Greece/Cyprus time (1 Jan 00:30 local is still
// 31 Dec in UTC) — and its month (0–11).
function athensYearMonth(iso: string): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Europe/Athens", year: "numeric", month: "numeric" })
    .formatToParts(new Date(iso));
  return {
    year: Number(parts.find((p) => p.type === "year")?.value),
    month: Number(parts.find((p) => p.type === "month")?.value) - 1,
  };
}

// Categorical slots 1 (blue) and 2 (orange) — checked with the dataviz
// skill's validator against the admin's white surface (all checks pass:
// CVD ΔE 24.7, contrast >= 3:1). The admin has no dark mode. Fixed per type,
// so a type keeps its color whatever the data.
const SERIES_COLORS: Record<CelebrationType, string> = {
  Marriage: "#2a78d6",
  Christening: "#eb6834",
};

function emptyMonths(): StackedBarDatum[] {
  return Array.from({ length: 12 }, () => ({
    label: "",
    values: { Marriage: 0, Christening: 0 },
  }));
}

export default function DashboardCharts({
  celebrations,
  serviceItems,
  years,
  defaultYear,
}: {
  celebrations: DashboardChartCelebration[];
  serviceItems: DashboardServiceItem[];
  years: number[];
  defaultYear: number;
}) {
  const t = useTranslations("dashboard.charts");
  const tTypes = useTranslations("celebrations.types");
  const locale = useLocale();
  const [year, setYear] = useState(defaultYear);

  const series: StackedBarSeries[] = useMemo(
    () => CELEBRATION_TYPES.map((type) => ({ key: type, label: tTypes(type), color: SERIES_COLORS[type] })),
    [tTypes]
  );

  // Month names only (Jan, Feb…) for the x-axis labels.
  const monthFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }),
    [locale]
  );
  const priceFormatter = useMemo(
    () => new Intl.NumberFormat(locale, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
    [locale]
  );
  const countFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const { incomeData, countData } = useMemo(() => {
    const income = emptyMonths();
    const count = emptyMonths();
    for (let month = 0; month < 12; month++) {
      const label = monthFormatter.format(new Date(Date.UTC(2000, month, 1)));
      income[month].label = label;
      count[month].label = label;
    }
    for (const c of celebrations) {
      const { year: y, month } = athensYearMonth(c.celebrationDate);
      if (y !== year) continue;
      income[month].values[c.type] += c.price;
      count[month].values[c.type] += 1;
    }
    return { incomeData: income, countData: count };
  }, [celebrations, year, monthFormatter]);

  // Agreed income per service in the chosen year, split by celebration type,
  // largest first.
  const servicesData = useMemo(() => {
    const byLabel = new Map<string, StackedBarDatum>();
    for (const item of serviceItems) {
      if (athensYearMonth(item.celebrationDate).year !== year) continue;
      const row = byLabel.get(item.label) ?? { label: item.label, values: { Marriage: 0, Christening: 0 } };
      row.values[item.type] += item.price;
      byLabel.set(item.label, row);
    }
    const total = (d: StackedBarDatum) => d.values.Marriage + d.values.Christening;
    return [...byLabel.values()].filter((d) => total(d) > 0).sort((a, b) => total(b) - total(a));
  }, [serviceItems, year]);

  return (
    <div className="mb-12">
      <div className="mb-6 flex items-center justify-end">
        <label className="flex items-center gap-3 text-xs font-medium tracking-wide text-muted uppercase">
          {t("yearLabel")}
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="input w-auto">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title={t("income.title")} subtitle={t("income.subtitle")}>
          <StackedBarChart
            data={incomeData}
            series={series}
            formatValue={(v) => priceFormatter.format(v)}
            totalLabel={t("total")}
            emptyLabel={t("noData", { year })}
            ariaLabel={t("income.title")}
          />
          <DataTable data={incomeData} series={series} format={(v) => priceFormatter.format(v)} />
        </ChartCard>
        <ChartCard title={t("count.title")} subtitle={t("count.subtitle")}>
          <StackedBarChart
            data={countData}
            series={series}
            formatValue={(v) => countFormatter.format(v)}
            totalLabel={t("total")}
            emptyLabel={t("noData", { year })}
            ariaLabel={t("count.title")}
            integerTicks
          />
          <DataTable data={countData} series={series} format={(v) => countFormatter.format(v)} />
        </ChartCard>
        <div className="lg:col-span-2">
          <ChartCard title={t("services.title")} subtitle={t("services.subtitle")}>
            <HorizontalBarChart
              data={servicesData}
              series={series}
              formatValue={(v) => priceFormatter.format(v)}
              totalLabel={t("total")}
              emptyLabel={t("services.noData", { year })}
              ariaLabel={t("services.title")}
            />
            <DataTable
              data={servicesData}
              series={series}
              format={(v) => priceFormatter.format(v)}
              firstColumn={t("services.service")}
            />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-6">
      <h2 className="font-serif text-lg text-foreground">{title}</h2>
      <p className="mb-4 text-xs text-muted">{subtitle}</p>
      {children}
    </div>
  );
}

// The same numbers as a table (accessibility / exact values).
function DataTable({
  data,
  series,
  format,
  firstColumn,
}: {
  data: StackedBarDatum[];
  series: StackedBarSeries[];
  format: (value: number) => string;
  // Header of the label column (default: "Month").
  firstColumn?: string;
}) {
  const t = useTranslations("dashboard.charts");
  const total = (d: StackedBarDatum) => series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0);
  if (data.every((d) => total(d) === 0)) return null;

  return (
    <details className="mt-4 text-xs">
      <summary className="cursor-pointer text-muted hover:text-accent-dark">{t("showTable")}</summary>
      <table className="mt-2 w-full">
        <thead className="text-left text-muted">
          <tr>
            <th className="py-1 font-medium">{firstColumn ?? t("month")}</th>
            {series.map((s) => (
              <th key={s.key} className="py-1 text-right font-medium">
                {s.label}
              </th>
            ))}
            <th className="py-1 text-right font-medium">{t("total")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-foreground">
          {data.map((d) => (
            <tr key={d.label}>
              <td className="py-1">{d.label}</td>
              {series.map((s) => (
                <td key={s.key} className="py-1 text-right tabular-nums">
                  {format(d.values[s.key] ?? 0)}
                </td>
              ))}
              <td className="py-1 text-right font-medium tabular-nums">{format(total(d))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Check, ExternalLink } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { saveCostAnalysisAction } from "./actions";

export interface CostAnalysisRow {
  serviceId: string;
  title: string;
  listPrice?: number; // the service's usual price (EUR)
  selected: boolean;
  price?: number; // agreed with the customer (EUR), when selected
  // Picked earlier but no longer offered for this type (deleted / changed).
  stale: boolean;
}

// "12,50" / "12.50" → 12.5; empty or invalid → null.
function parsePrice(value: string): number | null {
  const s = value.trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// 150.5 → "150,50", 300 → "300" (the Greek decimal comma, like the inputs).
const toInput = (n: number | undefined) =>
  n === undefined ? "" : (Number.isInteger(n) ? String(n) : n.toFixed(2)).replace(".", ",");

// The Cost analysis tab: tick the services provided for this celebration and
// enter the price agreed with the customer; the total updates as you type.
// Saved all at once (saveCostAnalysisAction). Root / owning Professional only.
export default function CostAnalysisManager({
  celebrationId,
  rows,
  canEditServices,
}: {
  celebrationId: string;
  rows: CostAnalysisRow[];
  // Only a Professional has a Services page to link to (Root uses "Act as").
  canEditServices: boolean;
}) {
  const t = useTranslations("celebrations.costAnalysis");
  const format = useFormatter();
  const euro = (n: number) => format.number(n, { style: "currency", currency: "EUR" });

  const [state, formAction, isPending] = useActionState(
    saveCostAnalysisAction.bind(null, celebrationId),
    {}
  );
  const [, startTransition] = useTransition();
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rows.map((r) => [r.serviceId, r.selected]))
  );
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.serviceId, toInput(r.selected ? r.price : r.listPrice)]))
  );
  const [dirty, setDirty] = useState(false);

  const toggle = (row: CostAnalysisRow, on: boolean) => {
    setSelected((prev) => ({ ...prev, [row.serviceId]: on }));
    // Ticking a service with no price typed yet starts from its list price.
    if (on && !prices[row.serviceId]?.trim() && row.listPrice !== undefined) {
      setPrices((prev) => ({ ...prev, [row.serviceId]: toInput(row.listPrice) }));
    }
    setDirty(true);
  };

  const { total, listTotal, count } = useMemo(() => {
    let total = 0;
    let listTotal = 0;
    let count = 0;
    for (const r of rows) {
      if (!selected[r.serviceId]) continue;
      count++;
      total += parsePrice(prices[r.serviceId] ?? "") ?? r.listPrice ?? 0;
      listTotal += r.listPrice ?? 0;
    }
    return { total, listTotal, count };
  }, [rows, selected, prices]);

  const payload = JSON.stringify(
    rows
      .filter((r) => selected[r.serviceId])
      .map((r) => ({ serviceId: r.serviceId, price: prices[r.serviceId] ?? "" }))
  );

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-surface px-8 py-16 text-center">
        <p className="text-sm text-muted">{t("empty")}</p>
        {canEditServices && (
          <Link href="/services" className="inline-flex items-center gap-1.5 text-sm text-accent-dark hover:underline">
            <ExternalLink size={14} />
            {t("manageServices")}
          </Link>
        )}
      </div>
    );
  }

  return (
    // Submitted by hand, not with <form action>: React 19 resets a form after
    // its action runs, which cleared the (controlled) checkboxes in the DOM
    // while the selection was still in state — ticks vanished on screen.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        setDirty(false);
        startTransition(() => formAction(formData));
      }}
    >
      <input type="hidden" name="items" value={payload} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("intro")}</p>
        {canEditServices && (
          <Link
            href="/services"
            className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent-dark"
          >
            <ExternalLink size={14} />
            {t("manageServices")}
          </Link>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-border">
        <div className="hidden grid-cols-[2.5rem_1fr_9rem_11rem] gap-4 bg-accent-soft/40 px-4 py-3 text-xs font-medium tracking-wide text-muted uppercase md:grid">
          <span />
          <span>{t("service")}</span>
          <span className="text-right">{t("listPrice")}</span>
          <span className="text-right">{t("agreedPrice")}</span>
        </div>
        <ul className="divide-y divide-border">
          {rows.map((row) => {
            const on = !!selected[row.serviceId];
            const inputId = `price-${row.serviceId}`;
            return (
              <li
                key={row.serviceId}
                className={`grid grid-cols-[2.5rem_1fr] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[2.5rem_1fr_9rem_11rem] ${
                  on ? "bg-emerald-50/60" : "odd:bg-surface even:bg-accent-soft/15"
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => toggle(row, e.target.checked)}
                  aria-label={t("include", { service: row.title })}
                  className="h-4 w-4 cursor-pointer rounded border-border accent-accent-dark"
                />
                <div className="min-w-0">
                  <span className={on ? "font-medium text-foreground" : "text-foreground"}>{row.title}</span>
                  {row.stale && <span className="ml-2 text-xs text-amber-700">{t("noLongerOffered")}</span>}
                  {/* Phones: the list price sits under the title. */}
                  <span className="block text-xs text-muted md:hidden">
                    {t("listPrice")}: {row.listPrice !== undefined ? euro(row.listPrice) : "—"}
                  </span>
                </div>
                <span className="hidden text-right text-muted tabular-nums md:block">
                  {row.listPrice !== undefined ? euro(row.listPrice) : "—"}
                </span>
                <label htmlFor={inputId} className="col-start-2 flex items-center gap-2 md:col-start-auto md:justify-end">
                  <span className="text-xs text-muted md:sr-only">{t("agreedPrice")}</span>
                  <input
                    id={inputId}
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={!on}
                    value={prices[row.serviceId] ?? ""}
                    onChange={(e) => {
                      setPrices((prev) => ({ ...prev, [row.serviceId]: e.target.value }));
                      setDirty(true);
                    }}
                    placeholder={row.listPrice !== undefined ? toInput(row.listPrice) : "0,00"}
                    className="input w-32 text-right tabular-nums disabled:opacity-40"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-accent-soft/20 px-4 py-4">
        <div className="text-xs text-muted">
          {t("selectedCount", { count, total: rows.length })}
          {count > 0 && listTotal !== total && (
            <span className="block">{t("atListPrices", { amount: euro(listTotal) })}</span>
          )}
        </div>
        <div className="text-right">
          <div className="text-xs font-medium tracking-wide text-muted uppercase">{t("total")}</div>
          <div className="font-serif text-2xl text-foreground tabular-nums">{euro(total)}</div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-accent-dark px-5 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {isPending ? t("saving") : t("save")}
        </button>
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.saved && !dirty && !isPending && (
          <p className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
            <Check size={14} />
            {t("saved")}
          </p>
        )}
        {dirty && !isPending && <p className="text-sm text-amber-700">{t("unsaved")}</p>}
      </div>
    </form>
  );
}

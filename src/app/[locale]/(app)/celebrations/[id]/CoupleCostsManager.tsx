"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Plus, Pencil, ArrowUp, ArrowDown, ArrowUpDown, Bell } from "lucide-react";
import FormDialog from "@/components/FormDialog";
import MobileCards from "@/components/MobileCards";
import CoupleCostForm, { type SerializedCoupleCost } from "./CoupleCostForm";
import DeleteCoupleCostButton from "./DeleteCoupleCostButton";
import { createCoupleCostAction, updateCoupleCostAction, deleteCoupleCostAction } from "./actions";

type DialogState = { mode: "create" } | { mode: "edit"; item: SerializedCoupleCost } | null;

type SortKey = "title" | "cost" | "dueDate" | "createdAt";
type Sort = { key: SortKey; dir: "asc" | "desc" };

// Default: due date, earliest first.
const DEFAULT_SORT: Sort = { key: "dueDate", dir: "asc" };

// Empty values (no due date) always sort last, whichever direction; ties fall
// back to creation date so the order is stable.
function compareCosts(a: SerializedCoupleCost, b: SerializedCoupleCost, sort: Sort): number {
  let c = 0;
  if (sort.key === "cost") {
    c = a.cost - b.cost;
  } else if (sort.key === "title") {
    c = a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  } else {
    // dueDate ("YYYY-MM-DD") / createdAt (ISO): string order is chronological.
    const av = a[sort.key] ?? "";
    const bv = b[sort.key] ?? "";
    if (av && !bv) return -1;
    if (!av && bv) return 1;
    c = av < bv ? -1 : av > bv ? 1 : 0;
  }
  if (c !== 0) return sort.dir === "asc" ? c : -c;
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}

const pad = (n: number) => String(n).padStart(2, "0");
// "YYYY-MM-DD" → "dd/mm/yyyy" (a calendar date, no zone).
const ymdToDMY = (value: string) => value.split("-").reverse().join("/");
// ISO instant → "dd/mm/yyyy" in the browser's own zone.
const localDMY = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

// true only after hydration — createdAt is shown in the browser's timezone,
// which the server can't know, so it renders after mount.
const noopSubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

// The Couple cost analysis tab: the couple's own expenses (title,
// description, cost, due date, reminder emails), full CRUD in a dialog, sortable columns and
// a total. Independent of the professional's Cost analysis tab.
export default function CoupleCostsManager({
  celebrationId,
  items,
}: {
  celebrationId: string;
  items: SerializedCoupleCost[];
}) {
  const t = useTranslations("celebrations.coupleCostAnalysis");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const isClient = useIsClient();
  const euro = (n: number) => format.number(n, { style: "currency", currency: "EUR" });
  const [dialog, setDialog] = useState<DialogState>(null);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);

  const sorted = useMemo(() => items.slice().sort((a, b) => compareCosts(a, b, sort)), [items, sort]);
  const total = items.reduce((sum, item) => sum + item.cost, 0);

  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }
    );
  const closeDialog = () => setDialog(null);

  const dueDate = (item: SerializedCoupleCost) =>
    item.dueDate ? ymdToDMY(item.dueDate) : <span className="text-muted">—</span>;
  const remindBell = (item: SerializedCoupleCost) =>
    item.remind && item.dueDate ? (
      <span
        title={t("table.remindOn")}
        aria-label={t("table.remindOn")}
        className="ml-1.5 inline-flex align-middle text-accent-dark"
      >
        <Bell size={12} aria-hidden="true" />
      </span>
    ) : null;
  const createdAt = (item: SerializedCoupleCost) => (isClient ? localDMY(item.createdAt) : "");
  const itemActions = (item: SerializedCoupleCost) => (
    <div className="flex items-center justify-end gap-4">
      <button
        type="button"
        onClick={() => setDialog({ mode: "edit", item })}
        title={t("edit")}
        aria-label={t("edit")}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <Pencil size={16} />
      </button>
      <DeleteCoupleCostButton action={deleteCoupleCostAction.bind(null, celebrationId, item.id)} />
    </div>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("intro")}</p>
        <button
          type="button"
          onClick={() => setDialog({ mode: "create" })}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent-dark px-4 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
        >
          <Plus size={16} />
          {t("add")}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-8 py-16 text-center">
          <p className="text-sm text-muted">{t("empty")}</p>
        </div>
      ) : (
        <>
          <MobileCards
            items={sorted}
            getKey={(item) => item.id}
            title={(item) => (
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  {item.title}
                  {remindBell(item)}
                </span>
                <span className="shrink-0 tabular-nums">{euro(item.cost)}</span>
              </span>
            )}
            fields={[
              {
                label: t("table.description"),
                render: (item) => item.description,
                wide: true,
                hidden: (item) => !item.description,
              },
              { label: t("table.dueDate"), render: dueDate },
              { label: t("table.createdAt"), render: createdAt },
            ]}
            actions={itemActions}
          />
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
                <tr>
                  <SortHeader label={t("table.title")} sortKey="title" sort={sort} onSort={toggleSort} />
                  <th className="px-4 py-3">{t("table.description")}</th>
                  <SortHeader label={t("table.dueDate")} sortKey="dueDate" sort={sort} onSort={toggleSort} />
                  <SortHeader
                    label={t("table.createdAt")}
                    sortKey="createdAt"
                    sort={sort}
                    onSort={toggleSort}
                  />
                  <SortHeader
                    label={t("table.cost")}
                    sortKey="cost"
                    sort={sort}
                    onSort={toggleSort}
                    className="text-right"
                  />
                  <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((item) => (
                  <tr key={item.id} className="odd:bg-surface even:bg-accent-soft/15">
                    <td className="px-4 py-3 text-foreground">
                      {item.title}
                      {remindBell(item)}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-muted" title={item.description}>
                      {item.description}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">{dueDate(item)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">{createdAt(item)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-foreground tabular-nums">
                      {euro(item.cost)}
                    </td>
                    <td className="px-4 py-3">{itemActions(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-accent-soft/20 px-4 py-4">
            <div className="text-xs text-muted">{t("count", { count: items.length })}</div>
            <div className="text-right">
              <div className="text-xs font-medium tracking-wide text-muted uppercase">{t("total")}</div>
              <div className="font-serif text-2xl text-foreground tabular-nums">{euro(total)}</div>
            </div>
          </div>
        </>
      )}

      <FormDialog
        open={dialog !== null}
        onClose={closeDialog}
        title={dialog?.mode === "edit" ? t("editTitle") : t("newTitle")}
      >
        {dialog?.mode === "create" && (
          <CoupleCostForm
            action={createCoupleCostAction.bind(null, celebrationId)}
            mode="create"
            onDone={closeDialog}
          />
        )}
        {dialog?.mode === "edit" && (
          <CoupleCostForm
            key={dialog.item.id}
            action={updateCoupleCostAction.bind(null, celebrationId, dialog.item.id)}
            mode="edit"
            initialItem={dialog.item}
            onDone={closeDialog}
          />
        )}
      </FormDialog>
    </div>
  );
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  className = "",
}: {
  label: string;
  sortKey: SortKey;
  sort: Sort;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-4 py-3 ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 uppercase transition-colors hover:text-accent-dark ${
          active ? "text-accent-dark" : ""
        }`}
      >
        {label}
        <Icon size={12} className={active ? "" : "opacity-50"} />
      </button>
    </th>
  );
}

"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Plus, Pencil, ExternalLink, ArrowUp, ArrowDown, ArrowUpDown, Bell } from "lucide-react";
import { Link } from "@/i18n/navigation";
import FormDialog from "@/components/FormDialog";
import TodoItemForm, { type SerializedTodoItem } from "./TodoItemForm";
import DeleteTodoItemButton from "./DeleteTodoItemButton";
import { formatDMY, isoLocalToDMY } from "./todoDates";
import {
  createTodoItemAction,
  updateTodoItemAction,
  deleteTodoItemAction,
  setTodoCompletedAction,
} from "./actions";

type DialogState = { mode: "create" } | { mode: "edit"; item: SerializedTodoItem } | null;

type SortKey = "title" | "description" | "scheduleAt" | "completedAt" | "price";
type Sort = { key: SortKey; dir: "asc" | "desc" };

// Default: scheduled date, earliest first.
const DEFAULT_SORT: Sort = { key: "scheduleAt", dir: "asc" };

// Empty values always sort last, whichever direction; ties fall back to
// scheduled date then title so the order is stable.
function compareTodos(a: SerializedTodoItem, b: SerializedTodoItem, sort: Sort): number {
  if (sort.key === "price") {
    // Numeric; todos without a price last (0 is a real price).
    if (a.price !== undefined && b.price === undefined) return -1;
    if (a.price === undefined && b.price !== undefined) return 1;
    if (a.price !== undefined && b.price !== undefined && a.price !== b.price) {
      return sort.dir === "asc" ? a.price - b.price : b.price - a.price;
    }
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  }
  const av = a[sort.key] ?? "";
  const bv = b[sort.key] ?? "";
  if (av && !bv) return -1;
  if (!av && bv) return 1;
  if (av && bv && av !== bv) {
    // scheduleAt/completedAt are ISO strings, so plain comparison is
    // chronological; text columns compare case-insensitively.
    const c =
      sort.key === "scheduleAt" || sort.key === "completedAt"
        ? av < bv
          ? -1
          : 1
        : av.localeCompare(bv, undefined, { sensitivity: "base" });
    if (c !== 0) return sort.dir === "asc" ? c : -c;
  }
  if (sort.key !== "scheduleAt") {
    const as = a.scheduleAt ?? "￿";
    const bs = b.scheduleAt ?? "￿";
    if (as !== bs) return as < bs ? -1 : 1;
  }
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

// true only after hydration — completedAt is shown in the browser's own
// timezone, which the server can't know, so it renders after mount.
const noopSubscribe = () => () => {};
function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

export default function TodosManager({
  celebrationId,
  items,
  standaloneHref,
}: {
  celebrationId: string;
  items: SerializedTodoItem[];
  // Link to the standalone todo-list page (shown on the Todo tab only).
  standaloneHref?: string;
}) {
  const t = useTranslations("celebrations.todos");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const isClient = useIsClient();
  const euro = (value: number) => format.number(value, { style: "currency", currency: "EUR" });
  const [dialog, setDialog] = useState<DialogState>(null);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);

  const visible = useMemo(
    () =>
      (hideCompleted ? items.filter((item) => !item.completedAt) : items)
        .slice()
        .sort((a, b) => compareTodos(a, b, sort)),
    [items, hideCompleted, sort]
  );

  const toggleSort = (key: SortKey) =>
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }
    );

  const closeDialog = () => setDialog(null);
  const completedCount = items.filter((item) => item.completedAt).length;
  // Total cost of every todo — not just the visible ones (the "hide
  // completed" filter doesn't change what the celebration costs).
  const totalCost = items.reduce((sum, item) => sum + (item.price ?? 0), 0);
  const pricedCount = items.filter((item) => item.price !== undefined).length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={hideCompleted}
            onChange={(e) => setHideCompleted(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-accent-dark"
          />
          {t("hideCompleted", { count: completedCount })}
        </label>

        <div className="flex items-center gap-4">
          {standaloneHref && (
            <Link
              href={standaloneHref}
              target="_blank"
              className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent-dark"
            >
              <ExternalLink size={14} />
              {t("openStandalone")}
            </Link>
          )}
          <button
            type="button"
            onClick={() => setDialog({ mode: "create" })}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent-dark px-4 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
          >
            <Plus size={16} />
            {t("add")}
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-8 py-16 text-center">
          <p className="text-sm text-muted">
            {items.length === 0 ? t("empty") : t("allCompleted")}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm md:min-w-[800px]">
            <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="w-10 px-4 py-3" />
                <SortHeader label={t("table.title")} sortKey="title" sort={sort} onSort={toggleSort} />
                <SortHeader
                  label={t("table.description")}
                  sortKey="description"
                  sort={sort}
                  onSort={toggleSort}
                  className="hidden md:table-cell"
                />
                <SortHeader
                  label={t("table.scheduleAt")}
                  sortKey="scheduleAt"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={t("table.completedAt")}
                  sortKey="completedAt"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={t("table.price")}
                  sortKey="price"
                  sort={sort}
                  onSort={toggleSort}
                  className="text-right"
                />
                <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((item) => {
                const done = !!item.completedAt;
                return (
                  <tr key={item.id} className="odd:bg-surface even:bg-accent-soft/15">
                    <td className="px-4 py-3">
                      <CompleteToggle celebrationId={celebrationId} item={item} />
                    </td>
                    <td className="px-4 py-3">
                      <span className={done ? "text-muted line-through" : "text-foreground"}>
                        {item.title}
                      </span>
                      {item.remind && !done && item.scheduleAt && (
                        <span
                          title={t("table.remindOn")}
                          aria-label={t("table.remindOn")}
                          className="ml-1.5 inline-flex align-middle text-accent-dark"
                        >
                          <Bell size={12} aria-hidden="true" />
                        </span>
                      )}
                      {/* Description column is hidden on small screens — show it here instead. */}
                      {item.description && (
                        <p className="mt-0.5 text-xs text-muted md:hidden">{item.description}</p>
                      )}
                    </td>
                    <td className="hidden max-w-xs truncate px-4 py-3 text-muted md:table-cell">
                      {item.description}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {item.scheduleAt ? isoLocalToDMY(item.scheduleAt) : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.completedAt ? (
                        <span className="text-emerald-700">
                          {isClient ? formatDMY(new Date(item.completedAt), "local") : ""}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-foreground tabular-nums">
                      {item.price !== undefined ? euro(item.price) : <span className="text-muted">—</span>}
                    </td>
                    <td className="px-4 py-3">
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
                        <DeleteTodoItemButton
                          action={deleteTodoItemAction.bind(null, celebrationId, item.id)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-4 flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1 rounded-lg border border-border bg-accent-soft/20 px-4 py-3">
          <span className="text-xs font-medium tracking-wide text-muted uppercase">{t("totalCost")}</span>
          <span className="font-serif text-xl text-foreground tabular-nums">{euro(totalCost)}</span>
          {pricedCount < items.length && (
            <span className="w-full text-right text-xs text-muted">
              {t("totalCostNote", { priced: pricedCount, total: items.length })}
            </span>
          )}
        </div>
      )}

      <FormDialog
        open={dialog !== null}
        onClose={closeDialog}
        title={dialog?.mode === "edit" ? t("editTitle") : t("newTitle")}
      >
        {dialog?.mode === "create" && (
          <TodoItemForm
            action={createTodoItemAction.bind(null, celebrationId)}
            mode="create"
            onDone={closeDialog}
          />
        )}
        {dialog?.mode === "edit" && (
          <TodoItemForm
            key={dialog.item.id}
            action={updateTodoItemAction.bind(null, celebrationId, dialog.item.id)}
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

// Quick complete/reopen straight from the table, without opening the dialog.
function CompleteToggle({
  celebrationId,
  item,
}: {
  celebrationId: string;
  item: SerializedTodoItem;
}) {
  const t = useTranslations("celebrations.todos");
  const [isPending, startTransition] = useTransition();
  const done = !!item.completedAt;
  const label = done ? t("markOpen") : t("markCompleted");

  return (
    <input
      type="checkbox"
      checked={done}
      disabled={isPending}
      onChange={(e) => {
        const completed = e.target.checked;
        startTransition(() => setTodoCompletedAction(celebrationId, item.id, completed));
      }}
      title={label}
      aria-label={label}
      className="h-4 w-4 cursor-pointer rounded border-border accent-accent-dark disabled:opacity-50"
    />
  );
}

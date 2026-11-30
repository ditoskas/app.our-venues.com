"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import DateTimeInput from "./DateTimeInput";

interface TodoItemFormState {
  error?: string;
  done?: boolean;
}

export interface SerializedTodoItem {
  id: string;
  title: string;
  description?: string;
  // "YYYY-MM-DDTHH:mm", UTC wall-clock (see todoItems.ts).
  scheduleAt?: string;
  // Full ISO timestamp.
  completedAt?: string;
  price?: number; // EUR
  remind?: boolean;
}

export default function TodoItemForm({
  action,
  mode,
  initialItem,
  onDone,
}: {
  action: (prevState: TodoItemFormState, formData: FormData) => Promise<TodoItemFormState>;
  mode: "create" | "edit";
  initialItem?: SerializedTodoItem;
  // Called after a successful save. The todo actions don't redirect (the
  // list lives on two pages — the Todo tab and the standalone /todos/[id]),
  // they revalidate and let the caller close its dialog.
  onDone?: () => void;
}) {
  const t = useTranslations("celebrations.todos.form");
  const [state, formAction, isPending] = useActionState(action, {});

  useEffect(() => {
    if (state.done) onDone?.();
  }, [state, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label={t("title")}>
        <input name="title" required defaultValue={initialItem?.title} className="input" />
      </Field>

      <Field label={t("description")}>
        <textarea
          name="description"
          rows={3}
          defaultValue={initialItem?.description}
          className="input"
        />
      </Field>

      <Field label={t("scheduleAt")} group>
        <DateTimeInput
          name="scheduleAt"
          label={t("scheduleAt")}
          defaultValue={initialItem?.scheduleAt}
          pickLabel={t("pickDate")}
          invalidMessage={t("invalidDateTime")}
        />
      </Field>

      <Field label={t("price")}>
        {/* Text + inputMode, not type="number": the Greek keyboard types a
            decimal comma, which a number input rejects. */}
        <input
          name="price"
          inputMode="decimal"
          autoComplete="off"
          pattern="[0-9]+([.,][0-9]{1,2})?"
          title={t("priceHint")}
          placeholder="0,00"
          defaultValue={
            initialItem?.price !== undefined ? (Number.isInteger(initialItem.price) ? String(initialItem.price) : initialItem.price.toFixed(2)).replace(".", ",") : ""
          }
          className="input"
        />
      </Field>

      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            name="remind"
            defaultChecked={!!initialItem?.remind}
            className="h-4 w-4 rounded border-border accent-accent-dark"
          />
          {t("remind")}
        </label>
        <p className="pl-6 text-xs text-muted">{t("remindNote")}</p>
      </div>

      <label className="flex items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          name="completed"
          defaultChecked={!!initialItem?.completedAt}
          className="h-4 w-4 rounded border-border accent-accent-dark"
        />
        {t("completed")}
      </label>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-accent-dark px-5 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {isPending ? t("saving") : mode === "create" ? t("createSubmit") : t("saveSubmit")}
        </button>
      </div>
    </form>
  );
}

// `group` renders a <div> instead of a <label>: the date field holds a
// button, and a wrapping label would forward clicks on it to the text input.
function Field({
  label,
  group,
  children,
}: {
  label: string;
  group?: boolean;
  children: React.ReactNode;
}) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="flex flex-col gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted uppercase">{label}</span>
      {children}
    </Tag>
  );
}

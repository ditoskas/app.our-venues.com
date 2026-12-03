"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import type { CoupleCostFormState } from "./actions";

export interface SerializedCoupleCost {
  id: string;
  title: string;
  description?: string;
  cost: number; // EUR
  dueDate?: string; // "YYYY-MM-DD"
  createdAt: string; // full ISO timestamp
  remind: boolean;
}

// 150.5 → "150,50", 300 → "300" (the Greek decimal comma).
const toInput = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2)).replace(".", ",");

// Create/edit form for one couple cost, used inside the FormDialog. The
// actions return { done: true } and the dialog closes via onDone.
export default function CoupleCostForm({
  action,
  mode,
  initialItem,
  onDone,
}: {
  action: (prevState: CoupleCostFormState, formData: FormData) => Promise<CoupleCostFormState>;
  mode: "create" | "edit";
  initialItem?: SerializedCoupleCost;
  onDone?: () => void;
}) {
  const t = useTranslations("celebrations.coupleCostAnalysis.form");
  const [state, formAction, isPending] = useActionState(action, {});

  useEffect(() => {
    if (state.done) onDone?.();
  }, [state, onDone]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label={t("title")}>
        <input name="title" required maxLength={200} defaultValue={initialItem?.title} className="input" />
      </Field>

      <Field label={t("description")}>
        <textarea
          name="description"
          rows={3}
          maxLength={5000}
          defaultValue={initialItem?.description}
          className="input"
        />
      </Field>

      <Field label={t("cost")}>
        {/* Text + inputMode, not type="number": the Greek keyboard types a
            decimal comma, which a number input rejects. */}
        <input
          name="cost"
          required
          inputMode="decimal"
          autoComplete="off"
          pattern="[0-9]+([.,][0-9]{1,2})?"
          title={t("costHint")}
          placeholder="0,00"
          defaultValue={initialItem ? toInput(initialItem.cost) : ""}
          className="input"
        />
      </Field>

      <Field label={t("dueDate")}>
        <input type="date" name="dueDate" defaultValue={initialItem?.dueDate} className="input" />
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted uppercase">{label}</span>
      {children}
    </label>
  );
}

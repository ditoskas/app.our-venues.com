"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { SERVICE_APPLIES_TO } from "@/lib/serviceAppliesTo";
import type { SerializedService } from "./ServicesManager";

interface ServiceFormState {
  error?: string;
}

export default function ServiceForm({
  action,
  mode,
  initialService,
}: {
  action: (prevState: ServiceFormState, formData: FormData) => Promise<ServiceFormState>;
  mode: "create" | "edit";
  initialService?: SerializedService;
}) {
  const t = useTranslations("services");
  const [state, formAction, isPending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label={t("form.title")}>
        <input name="title" required maxLength={200} defaultValue={initialService?.title} className="input" />
      </Field>

      <Field label={t("form.price")}>
        {/* Text + inputMode, not type="number": the Greek keyboard types a
            decimal comma, which a number input rejects. */}
        <input
          name="price"
          inputMode="decimal"
          autoComplete="off"
          pattern="[0-9]+([.,][0-9]{1,2})?"
          title={t("form.priceHint")}
          placeholder="0,00"
          defaultValue={
            initialService?.price !== undefined ? (Number.isInteger(initialService.price) ? String(initialService.price) : initialService.price.toFixed(2)).replace(".", ",") : ""
          }
          className="input"
        />
      </Field>

      <Field label={t("form.appliesTo")}>
        <select name="appliesTo" defaultValue={initialService?.appliesTo ?? "Both"} className="input">
          {SERVICE_APPLIES_TO.map((value) => (
            <option key={value} value={value}>
              {t(`appliesTo.${value}`)}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t("form.notes")}>
        <textarea
          name="notes"
          rows={4}
          maxLength={5000}
          placeholder={t("form.notesPlaceholder")}
          defaultValue={initialService?.notes}
          className="input"
        />
      </Field>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-accent-dark px-5 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {isPending ? t("form.saving") : mode === "create" ? t("form.createSubmit") : t("form.saveSubmit")}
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

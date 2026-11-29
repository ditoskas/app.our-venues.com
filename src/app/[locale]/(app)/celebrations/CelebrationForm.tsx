"use client";

import { useActionState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwordRules";
import { useTranslations } from "next-intl";
import ProfessionalPicker, {
  type ProfessionalOption,
} from "@/components/ProfessionalPicker";
import type { Celebration, CelebrationType } from "@/lib/celebrations";
import type { Role } from "@/lib/users";

const CELEBRATION_TYPES: CelebrationType[] = ["Marriage", "Christening"];

interface CelebrationFormState {
  error?: string;
}

interface CelebrationFormProps {
  action: (
    prevState: CelebrationFormState,
    formData: FormData
  ) => Promise<CelebrationFormState>;
  mode: "create" | "edit";
  role: Role;
  professionals: ProfessionalOption[];
  initialCelebration?: Pick<
    Celebration,
    "title" | "type" | "professionalId" | "husband" | "wife" | "storageQuotaMB" | "price"
  >;
}

export default function CelebrationForm({
  action,
  mode,
  role,
  professionals,
  initialCelebration,
}: CelebrationFormProps) {
  const t = useTranslations("celebrations.form");
  const tTypes = useTranslations("celebrations.types");
  const [state, formAction, isPending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label={t("title")}>
        <input
          name="title"
          required
          placeholder={t("titlePlaceholder")}
          defaultValue={initialCelebration?.title}
          className="input"
        />
      </Field>

      <Field label={t("type")}>
        <select
          name="type"
          required
          defaultValue={initialCelebration?.type ?? "Marriage"}
          className="input"
        >
          {CELEBRATION_TYPES.map((type) => (
            <option key={type} value={type}>
              {tTypes(type)}
            </option>
          ))}
        </select>
      </Field>

      {role === "Root" && (
        <Field label={t("professional")}>
          <ProfessionalPicker
            professionals={professionals}
            defaultValue={initialCelebration?.professionalId}
          />
        </Field>
      )}

      {/* Root/Professional only — the server ignores it from a Couple. */}
      {role !== "Couple" && (
        <Field label={t("storageQuota")}>
          <input
            type="number"
            name="storageQuotaMB"
            min={1}
            step={1}
            inputMode="numeric"
            placeholder={t("storageQuotaPlaceholder")}
            defaultValue={initialCelebration?.storageQuotaMB}
            className="input"
          />
          <span className="text-xs text-muted">{t("storageQuotaHint")}</span>
        </Field>
      )}

      {/* Root/Professional only, like the quota — feeds the dashboard income chart. */}
      {role !== "Couple" && (
        <Field label={t("price")}>
          <input
            type="number"
            name="price"
            min={0}
            step="0.01"
            inputMode="decimal"
            placeholder={t("pricePlaceholder")}
            defaultValue={initialCelebration?.price}
            className="input"
          />
        </Field>
      )}

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-xs font-medium tracking-wide text-accent-dark uppercase">
          {t("husband")}
        </legend>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label={t("firstName")}>
            <input
              name="husbandFirstName"
              required
              defaultValue={initialCelebration?.husband.firstName}
              className="input"
            />
          </Field>
          <Field label={t("lastName")}>
            <input
              name="husbandLastName"
              required
              defaultValue={initialCelebration?.husband.lastName}
              className="input"
            />
          </Field>
          <Field label={t("email")}>
            <input
              type="email"
              name="husbandEmail"
              defaultValue={initialCelebration?.husband.email}
              className="input"
            />
          </Field>
          <Field label={t("mobile")}>
            <input
              name="husbandMobile"
              defaultValue={initialCelebration?.husband.mobile}
              className="input"
            />
          </Field>
          <Field label={t("loginPassword")}>
            <input
              type="password"
              name="husbandPassword"
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className="input"
            />
            <span className="text-xs text-muted">{t("loginPasswordHint", { min: MIN_PASSWORD_LENGTH })}</span>
          </Field>
        </div>
      </fieldset>

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-xs font-medium tracking-wide text-accent-dark uppercase">
          {t("wife")}
        </legend>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label={t("firstName")}>
            <input
              name="wifeFirstName"
              required
              defaultValue={initialCelebration?.wife.firstName}
              className="input"
            />
          </Field>
          <Field label={t("lastName")}>
            <input
              name="wifeLastName"
              required
              defaultValue={initialCelebration?.wife.lastName}
              className="input"
            />
          </Field>
          <Field label={t("email")}>
            <input
              type="email"
              name="wifeEmail"
              defaultValue={initialCelebration?.wife.email}
              className="input"
            />
          </Field>
          <Field label={t("mobile")}>
            <input
              name="wifeMobile"
              defaultValue={initialCelebration?.wife.mobile}
              className="input"
            />
          </Field>
          <Field label={t("loginPassword")}>
            <input
              type="password"
              name="wifePassword"
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className="input"
            />
            <span className="text-xs text-muted">{t("loginPasswordHint", { min: MIN_PASSWORD_LENGTH })}</span>
          </Field>
        </div>
      </fieldset>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-accent-dark px-5 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {isPending
            ? t("saving")
            : mode === "create"
              ? t("createSubmit")
              : t("saveSubmit")}
        </button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted uppercase">
        {label}
      </span>
      {children}
    </label>
  );
}

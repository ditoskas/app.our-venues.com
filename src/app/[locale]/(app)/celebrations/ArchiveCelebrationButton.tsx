"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Archive, RotateCw, Check, X } from "lucide-react";
import type { CelebrationFormState } from "./actions";

// Archive (or, after a failed attempt, retry) with an inline confirmation —
// same pattern as DeleteCelebrationButton. Archiving locks the celebration
// for good, so the confirmation says so.
export default function ArchiveCelebrationButton({
  action,
  retry = false,
}: {
  action: () => Promise<CelebrationFormState>;
  retry?: boolean;
}) {
  const t = useTranslations("celebrations.archive");
  const tCommon = useTranslations("celebrations");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const label = retry ? t("retry") : t("archive");

  if (!confirming) {
    return (
      <span className="inline-flex items-center gap-2">
        {error && <span className="max-w-48 text-xs text-red-600">{error}</span>}
        <button
          type="button"
          onClick={() => setConfirming(true)}
          title={label}
          aria-label={label}
          className="text-muted transition-colors hover:text-accent-dark"
        >
          {retry ? <RotateCw size={16} /> : <Archive size={16} />}
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span className="max-w-56 text-xs text-muted">{t("confirm")}</span>
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await action();
            setError(result.error ?? null);
            setConfirming(false);
          })
        }
        title={tCommon("confirmAction")}
        aria-label={tCommon("confirmAction")}
        className="text-accent-dark hover:opacity-75 disabled:opacity-50"
      >
        <Check size={16} />
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        title={tCommon("cancel")}
        aria-label={tCommon("cancel")}
        className="text-muted hover:text-foreground"
      >
        <X size={16} />
      </button>
    </span>
  );
}

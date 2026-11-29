"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw, X } from "lucide-react";

// Single click, no two-step confirm (unlike DeleteLiveEventItemButton):
// publishing or denying isn't destructive — the photo stays either way, only
// its status changes, and a denied one can be restored. Recovered from the
// 2026-08 snapshot (branch recovered/thinkpositive-2026-08-26).
export default function LiveEventModerationButtons({
  onPublish,
  onDeny,
}: {
  // Omitted = that button isn't shown (a published photo can only be denied,
  // a denied one only restored).
  onPublish?: () => Promise<void>;
  onDeny?: () => Promise<void>;
}) {
  const t = useTranslations("celebrations.liveEvents");
  const [isPending, startTransition] = useTransition();

  return (
    <span className="inline-flex items-center gap-3">
      {onPublish && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => onPublish())}
          title={t("publish")}
          aria-label={t("publish")}
          className="text-muted transition-colors hover:text-emerald-600 disabled:opacity-50"
        >
          <Check size={16} />
        </button>
      )}
      {onDeny && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => onDeny())}
          title={t("deny")}
          aria-label={t("deny")}
          className="text-muted transition-colors hover:text-red-600 disabled:opacity-50"
        >
          <X size={16} />
        </button>
      )}
    </span>
  );
}

// A denied photo back to the public feed.
export function LiveEventRestoreButton({ onRestore }: { onRestore: () => Promise<void> }) {
  const t = useTranslations("celebrations.liveEvents");
  const [isPending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => onRestore())}
      title={t("restore")}
      aria-label={t("restore")}
      className="text-muted transition-colors hover:text-emerald-600 disabled:opacity-50"
    >
      <RotateCcw size={16} />
    </button>
  );
}

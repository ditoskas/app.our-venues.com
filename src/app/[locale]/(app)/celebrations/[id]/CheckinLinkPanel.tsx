"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check, ClipboardCheck, Copy, KeyRound, RefreshCw, Trash2, X } from "lucide-react";
import { createCheckinKeyAction, revokeCheckinKeyAction } from "./actions";

// Events tab: the door check-in page opens for logged-in users from each
// event's "Check-in" action; this panel manages the optional secret link for
// staff who don't have an account.
export default function CheckinLinkPanel({
  celebrationId,
  staffLink,
}: {
  celebrationId: string;
  staffLink: string | null; // full link incl. ?key=…, null when none exists
}) {
  const t = useTranslations("celebrations.checkin");
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<"replace" | "remove" | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (fn: () => Promise<void>) =>
    startTransition(async () => {
      await fn();
      setConfirm(null);
    });

  const copy = async () => {
    if (!staffLink) return;
    try {
      await navigator.clipboard.writeText(staffLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable — the link is visible to select by hand
    }
  };

  return (
    <section className="mb-6 rounded-lg border border-border bg-surface px-6 py-4">
      <h3 className="mb-1 flex items-center gap-2 font-serif text-lg text-foreground">
        <ClipboardCheck size={18} className="text-accent-dark" />
        {t("panelTitle")}
      </h3>
      <p className="mb-3 max-w-3xl text-sm text-muted">{t("panelDescription")}</p>

      {staffLink ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <code className="max-w-full rounded bg-accent-soft/20 px-2 py-1 font-mono text-xs break-all text-accent-dark">
              {staffLink}
            </code>
            <button type="button" onClick={copy} title={copied ? t("copied") : t("copy")} aria-label={copied ? t("copied") : t("copy")} className="text-muted hover:text-accent-dark">
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          {confirm ? (
            <span className="flex items-center gap-3 text-sm">
              {confirm === "replace" ? t("replaceConfirm") : t("removeConfirm")}
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  run(() =>
                    confirm === "replace" ? createCheckinKeyAction(celebrationId) : revokeCheckinKeyAction(celebrationId)
                  )
                }
                className="font-medium text-red-600 hover:underline disabled:opacity-50"
              >
                {t("yes")}
              </button>
              <button type="button" onClick={() => setConfirm(null)} className="text-muted hover:underline">
                <X size={14} />
              </button>
            </span>
          ) : (
            <span className="flex items-center gap-4 text-sm">
              <button type="button" onClick={() => setConfirm("replace")} className="flex items-center gap-1 text-muted hover:text-accent-dark">
                <RefreshCw size={13} /> {t("replace")}
              </button>
              <button type="button" onClick={() => setConfirm("remove")} className="flex items-center gap-1 text-muted hover:text-red-600">
                <Trash2 size={13} /> {t("remove")}
              </button>
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={isPending}
          onClick={() => run(() => createCheckinKeyAction(celebrationId))}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-4 py-2 text-sm text-foreground transition-colors hover:bg-accent-soft/40 disabled:opacity-50"
        >
          <KeyRound size={14} /> {t("create")}
        </button>
      )}
    </section>
  );
}

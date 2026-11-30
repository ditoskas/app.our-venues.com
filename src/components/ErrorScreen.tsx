"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";

// Shared body of the error.tsx boundaries. Without them any thrown error —
// a page render failure or a Server Action that fails (e.g. saved from a page
// loaded before a deploy, or a too-large upload) — showed Next's bare crash
// screen. Picks a message for the two known causes:
//  - "updated": the page is from an older deployment, its Server Action IDs
//    no longer exist on the server → only a reload helps.
//  - "tooLarge": the form's upload exceeded serverActions.bodySizeLimit
//    (next.config.ts).
type Kind = "updated" | "tooLarge" | "generic";

function classify(error: Error): Kind {
  const message = error.message;
  if (unstable_isUnrecognizedActionError(error)) return "updated";
  if (/body exceeded/i.test(message)) return "tooLarge";
  return "generic";
}

export default function ErrorScreen({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("errorPage");
  const kind = classify(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-2xl border border-border bg-surface px-6 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-accent-dark" aria-hidden="true" />
      <h1 className="font-serif text-2xl text-foreground">{t(`${kind}.title`)}</h1>
      <p className="text-sm text-muted">{t(`${kind}.message`)}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {kind !== "updated" && (
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex items-center gap-2 rounded-md border border-border px-5 py-2 text-sm font-medium tracking-wide text-foreground hover:bg-accent-soft/40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t("tryAgain")}
          </button>
        )}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 rounded-md bg-accent-dark px-5 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t("reload")}
        </button>
      </div>
      {error.digest && <p className="font-mono text-xs text-muted">{t("reference", { digest: error.digest })}</p>}
    </div>
  );
}

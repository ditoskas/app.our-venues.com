import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { isCelebrationLocked } from "@/lib/celebrations";
import { archiveInfo } from "@/lib/archive";
import { ArchiveBanner } from "../ArchiveStatus";
import { requireCelebrationAccess } from "./access";
import CelebrationTabsNav from "./CelebrationTabsNav";

export const dynamic = "force-dynamic";

export default async function CelebrationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user, celebration } = await requireCelebrationAccess(id);
  const t = await getTranslations("celebrations");

  return (
    <div>
      <Link
        href="/celebrations"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent-dark"
      >
        <ArrowLeft size={14} />
        {t("backToList")}
      </Link>

      <h1 className="mb-6 font-serif text-4xl text-foreground">{celebration.title}</h1>

      {isCelebrationLocked(celebration) && (
        <ArchiveBanner celebrationId={id} info={archiveInfo(celebration)} />
      )}

      <CelebrationTabsNav
        celebrationId={id}
        showCostAnalysis={user.role !== "Couple"}
        showCoupleCostAnalysis={user.role !== "Professional"}
      />

      {/* Archived = read-only: a disabled fieldset disables every input and
          button of every tab at once (the actions refuse changes anyway). */}
      <fieldset disabled={isCelebrationLocked(celebration)} className="m-0 mt-8 min-w-0 border-0 p-0">
        {children}
      </fieldset>
    </div>
  );
}

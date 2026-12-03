"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import MobileSectionSelect from "@/components/MobileSectionSelect";

const TABS = [
  { key: "celebrationInfo", segment: "" },
  { key: "coupleInfo", segment: "couple-info" },
  { key: "story", segment: "story" },
  { key: "events", segment: "events" },
  { key: "liveEvents", segment: "live-events" },
  { key: "guests", segment: "guests" },
  { key: "todos", segment: "todos" },
  { key: "domain", segment: "domain" },
  // Root / the owning Professional only (prices and margins) — see layout.tsx.
  { key: "costAnalysis", segment: "cost-analysis" },
  // The Couple's own costs (separate collection) — Couple / Root only.
  { key: "coupleCostAnalysis", segment: "couple-cost-analysis" },
] as const;

// Tab bar from md up; on phones a dropdown (MobileSectionSelect) instead.
export default function CelebrationTabsNav({
  celebrationId,
  showCostAnalysis,
  showCoupleCostAnalysis,
}: {
  celebrationId: string;
  showCostAnalysis: boolean;
  showCoupleCostAnalysis: boolean;
}) {
  const pathname = usePathname();
  const t = useTranslations("celebrations.tabs");
  const base = `/celebrations/${celebrationId}`;
  const tabs = TABS.filter(
    (tab) =>
      (tab.key !== "costAnalysis" || showCostAnalysis) &&
      (tab.key !== "coupleCostAnalysis" || showCoupleCostAnalysis)
  ).map((tab) => ({
    key: tab.key,
    href: tab.segment ? `${base}/${tab.segment}` : base,
  }));
  // Deeper pages (e.g. a seating layout under events/…) belong to their tab.
  const active =
    tabs.find((tab) => pathname === tab.href) ??
    tabs.find((tab) => tab.href !== base && pathname.startsWith(`${tab.href}/`)) ??
    tabs[0];

  return (
    <>
      <MobileSectionSelect
        className="md:hidden"
        label={t(active.key)}
        activeHref={active.href}
        options={tabs.map((tab) => ({ href: tab.href, label: t(tab.key) }))}
      />
      <nav className="hidden border-b border-border md:block">
        <ul className="flex gap-6 whitespace-nowrap">
          {tabs.map((tab) => {
            const isActive = tab.key === active.key;
            return (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  className={`inline-block border-b-2 pb-3 text-sm font-medium tracking-wide transition-colors ${
                    isActive
                      ? "border-accent text-accent-dark"
                      : "border-transparent text-muted hover:text-foreground"
                  }`}
                >
                  {t(tab.key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

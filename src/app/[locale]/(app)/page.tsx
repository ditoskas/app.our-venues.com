import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requirePageRole } from "@/lib/auth";
import { DASHBOARD_SECTIONS_BY_ROLE } from "@/lib/roleAccess";
import { celebrationIncome, listCelebrations } from "@/lib/celebrations";
import { canAccessCelebration } from "@/lib/celebrationAccess";
import type { User } from "@/lib/users";
import { listServices } from "@/lib/services";
import DashboardCharts, { type DashboardChartCelebration, type DashboardServiceItem } from "./DashboardCharts";

export const dynamic = "force-dynamic";

interface ChartsData {
  celebrations: DashboardChartCelebration[];
  serviceItems: DashboardServiceItem[];
  years: number[];
  defaultYear: number;
}

// Charts (CLAUDE.md "Dashboard charts") for Root and Professionals only,
// scoped exactly like the Celebrations list (canAccessCelebration): a
// Professional sees only their own celebrations' income/counts, Root sees
// all. A Couple gets no charts. Only celebrations with a date are counted.
async function loadChartsData(user: User): Promise<ChartsData | null> {
  if (user.role !== "Root" && user.role !== "Professional") return null;

  const visible = (await listCelebrations()).filter((c) => canAccessCelebration(user, c) && c.celebrationDate);
  const celebrations: DashboardChartCelebration[] = visible.map((c) => ({
    type: c.type,
    // Income = the agreed prices in the celebration's Cost analysis.
    price: celebrationIncome(c),
    celebrationDate: c.celebrationDate!.toISOString(),
  }));

  // Services chart: every service picked in a celebration's Cost analysis,
  // at its agreed price. A Professional sees each under its current title
  // (a rename doesn't split it in two); Root sees the saved titles across all
  // professionals, so the same service name adds up across them.
  const currentTitles = new Map<string, string>();
  if (user.role === "Professional" && user.professionalId) {
    for (const s of await listServices(user.professionalId)) currentTitles.set(s._id.toString(), s.title);
  }
  const serviceItems: DashboardServiceItem[] = visible.flatMap((c) =>
    (c.costAnalysis ?? []).map((item) => ({
      label: currentTitles.get(item.serviceId) ?? item.title,
      type: c.type,
      price: item.price,
      celebrationDate: c.celebrationDate!.toISOString(),
    }))
  );

  // Every year that has a celebration (future bookings included) plus the
  // current one. Opens on the current year when it has celebrations, else on
  // the nearest year that does.
  const currentYear = new Date().getFullYear();
  const dataYears = [...new Set(celebrations.map((c) => new Date(c.celebrationDate).getFullYear()))];
  const years = [...new Set([currentYear, ...dataYears])].sort((a, b) => a - b);
  const defaultYear = dataYears.includes(currentYear) || dataYears.length === 0
    ? currentYear
    : dataYears.reduce((best, y) => (Math.abs(y - currentYear) < Math.abs(best - currentYear) ? y : best));

  return { celebrations, serviceItems, years, defaultYear };
}

export default async function DashboardPage() {
  const [t, user] = await Promise.all([
    getTranslations("dashboard"),
    requirePageRole(["Root", "Professional", "Couple"]),
  ]);
  const sectionKeys = DASHBOARD_SECTIONS_BY_ROLE[user.role];
  const chartsData = await loadChartsData(user);

  return (
    <div>
      <div className="mb-12 border-b border-border pb-8">
        <p className="mb-2 text-xs font-medium tracking-[0.18em] text-accent-dark uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="font-serif text-4xl text-foreground">{t("title")}</h1>
        <p className="mt-3 max-w-lg text-sm text-muted">{t("subtitle")}</p>
      </div>

      {chartsData && (
        <DashboardCharts
          celebrations={chartsData.celebrations}
          serviceItems={chartsData.serviceItems}
          years={chartsData.years}
          defaultYear={chartsData.defaultYear}
        />
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {sectionKeys.map((key) => (
          <Link
            key={key}
            href={`/${key}`}
            className="group rounded-lg border border-border bg-surface p-6 transition-colors hover:border-accent"
          >
            <h2 className="font-serif text-xl text-foreground group-hover:text-accent-dark">
              {t(`sections.${key}.label`)}
            </h2>
            <p className="mt-2 text-sm text-muted">
              {t(`sections.${key}.description`)}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

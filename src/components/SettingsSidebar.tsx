"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import MobileSectionSelect from "./MobileSectionSelect";

const SIDEBAR_ITEMS = [
  { key: "general", href: "/settings" },
  { key: "users", href: "/settings/users" },
  { key: "subscriptionPackages", href: "/settings/subscription-packages" },
  { key: "logActions", href: "/settings/log-actions" },
] as const;

// Side menu from md up; on phones a dropdown at the top instead.
export default function SettingsSidebar() {
  const pathname = usePathname();
  const t = useTranslations("settings.sidebar");
  const tNav = useTranslations("nav");
  // "General" (/settings) only on its own page — every settings path starts
  // with /settings/, so a prefix match would mark it active everywhere.
  const isActive = (href: string) =>
    href === "/settings" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const active = SIDEBAR_ITEMS.find((item) => isActive(item.href)) ?? SIDEBAR_ITEMS[0];

  return (
    <>
      <MobileSectionSelect
        className="mb-6 md:hidden"
        label={tNav("settings")}
        activeHref={active.href}
        options={SIDEBAR_ITEMS.map((item) => ({ href: item.href, label: t(item.key) }))}
      />
      <aside className="hidden w-48 shrink-0 md:block">
        <p className="mb-4 text-xs font-medium tracking-[0.18em] text-accent-dark uppercase">
          {tNav("settings")}
        </p>
        <nav>
          <ul className="flex flex-col gap-1 border-l border-border">
            {SIDEBAR_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`-ml-px block border-l-2 py-1.5 pl-4 text-sm transition-colors ${
                    isActive(item.href)
                      ? "border-accent text-accent-dark"
                      : "border-transparent text-muted hover:text-foreground"
                  }`}
                >
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}

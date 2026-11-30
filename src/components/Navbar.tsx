"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import UserMenu from "./UserMenu";
import logo from "@/assets/brand/logo-vertical.png";

import { NAV_KEYS_BY_ROLE, navHref } from "@/lib/roleAccess";
import type { Role } from "@/lib/users";

// Desktop (md+): links + user menu inline. Below md: a menu button opening a
// panel under the header with the same links, then Profile / Logout.
export default function Navbar({
  displayName,
  role,
  logoutAction,
}: {
  displayName: string;
  role: Role;
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const t = useTranslations();
  const tNav = useTranslations("nav");
  // The mobile panel remembers the page it was opened on, so it is closed
  // again as soon as a link navigates elsewhere (no effect needed).
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  // "/" (dashboard) only matches itself, not every page.
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const keys = NAV_KEYS_BY_ROLE[role];

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-surface/90 backdrop-blur">
      <div className="flex h-16 w-full items-center justify-between px-4 sm:px-6 md:h-20 lg:px-10">
        <Link href="/" className="shrink-0">
          <Image src={logo} alt={t("brand")} priority className="h-9 w-auto md:h-10" />
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          <nav>
            <ul className="flex items-center gap-8">
              {keys.map((key) => {
                const href = navHref(key);
                const active = isActive(href);
                return (
                  <li key={key}>
                    <Link
                      href={href}
                      className={`group relative py-2 text-xs font-medium tracking-[0.18em] uppercase transition-colors ${
                        active ? "text-accent-dark" : "text-muted hover:text-foreground"
                      }`}
                    >
                      {tNav(key)}
                      <span
                        className={`absolute -bottom-0.5 left-0 h-px bg-accent transition-all duration-300 ${
                          active ? "w-full" : "w-0 group-hover:w-full"
                        }`}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-l border-border pl-6">
            <UserMenu displayName={displayName} logoutAction={logoutAction} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpenOn(open ? null : pathname)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
          className="-mr-2 rounded-md p-2 text-foreground transition-colors hover:bg-accent-soft/40 md:hidden"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {open && (
        <div id="mobile-nav" className="border-t border-border bg-surface md:hidden">
          <nav className="px-4 py-3">
            <ul className="flex flex-col">
              {keys.map((key) => {
                const href = navHref(key);
                return (
                  <li key={key}>
                    <Link
                      href={href}
                      className={`block rounded-md px-3 py-3 text-sm font-medium tracking-[0.12em] uppercase ${
                        isActive(href) ? "bg-accent-soft/50 text-accent-dark" : "text-foreground hover:bg-accent-soft/30"
                      }`}
                    >
                      {tNav(key)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="border-t border-border px-4 py-3">
            <p className="px-3 pb-2 text-xs text-muted">{displayName}</p>
            <Link
              href="/profile"
              className="block rounded-md px-3 py-3 text-sm text-foreground hover:bg-accent-soft/30"
            >
              {tNav("profile")}
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="block w-full rounded-md px-3 py-3 text-left text-sm text-foreground hover:bg-accent-soft/30"
              >
                {tNav("logout")}
              </button>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}

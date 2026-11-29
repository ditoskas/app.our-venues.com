"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "@/i18n/navigation";

export interface SectionOption {
  href: string;
  label: string;
}

// Phones (below md): a section switcher in place of a tab bar / side menu.
// A native <select> so the phone opens its own picker; choosing an option
// navigates there. Callers hide it from md up (`className`) and show their
// desktop navigation instead.
export default function MobileSectionSelect({
  options,
  activeHref,
  label,
  className = "",
}: {
  options: SectionOption[];
  activeHref: string;
  label: string;
  className?: string;
}) {
  const router = useRouter();

  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label}</span>
      <select
        value={activeHref}
        onChange={(e) => router.push(e.target.value)}
        className="w-full appearance-none rounded-md border border-border bg-surface py-2.5 pr-10 pl-3 text-sm font-medium text-foreground outline-none focus:border-accent"
      >
        {options.map((o) => (
          <option key={o.href} value={o.href}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
    </label>
  );
}

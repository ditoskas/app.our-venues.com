import type { ReactNode } from "react";

export interface CardField<T> {
  label: string;
  render: (item: T) => ReactNode;
  // Spans both columns (long text, addresses…). Short values sit two per row.
  wide?: boolean;
  // Hide the field for this item (e.g. nothing to show).
  hidden?: (item: T) => boolean;
}

// Phones (below md): a list of cards in place of a wide table — every field
// visible, scrolling only up and down. The caller keeps its table for md and
// up (`hidden md:block`) and passes the same actions it renders in the table.
export default function MobileCards<T>({
  items,
  getKey,
  title,
  subtitle,
  fields,
  actions,
  cardClassName,
}: {
  items: T[];
  getKey: (item: T) => string;
  title: (item: T) => ReactNode;
  subtitle?: (item: T) => ReactNode;
  fields: CardField<T>[];
  actions?: (item: T) => ReactNode;
  cardClassName?: (item: T) => string;
}) {
  return (
    <ul className="flex flex-col gap-4 md:hidden">
      {items.map((item) => (
        <li
          key={getKey(item)}
          className={`rounded-lg border border-border p-4 ${cardClassName?.(item) || "bg-surface"}`}
        >
          <div className="font-medium break-words text-foreground">{title(item)}</div>
          {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle(item)}</div>}

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {fields
              .filter((f) => !f.hidden?.(item))
              .map((f) => (
                <div key={f.label} className={`min-w-0 ${f.wide ? "col-span-2" : ""}`}>
                  <dt className="text-xs tracking-wide text-muted uppercase">{f.label}</dt>
                  <dd className="break-words text-foreground">{f.render(item)}</dd>
                </div>
              ))}
          </dl>

          {actions && <div className="mt-4 border-t border-border pt-3">{actions(item)}</div>}
        </li>
      ))}
    </ul>
  );
}

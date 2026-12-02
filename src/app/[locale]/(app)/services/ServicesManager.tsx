"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import FormDialog from "@/components/FormDialog";
import MobileCards from "@/components/MobileCards";
import type { ServiceAppliesTo } from "@/lib/serviceAppliesTo";
import ServiceForm from "./ServiceForm";
import DeleteServiceButton from "./DeleteServiceButton";
import { createServiceAction, updateServiceAction, deleteServiceAction } from "./actions";

export interface SerializedService {
  _id: string;
  title: string;
  price?: number;
  appliesTo: ServiceAppliesTo;
  notes?: string;
}

type DialogState = { mode: "create" } | { mode: "edit"; service: SerializedService } | null;

export default function ServicesManager({ services }: { services: SerializedService[] }) {
  const t = useTranslations("services");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return services;
    return services.filter((s) =>
      `${s.title} ${t(`appliesTo.${s.appliesTo}`)} ${s.notes ?? ""}`.toLocaleLowerCase().includes(q)
    );
  }, [services, query, t]);

  const priceText = (s: SerializedService) =>
    s.price !== undefined ? (
      format.number(s.price, { style: "currency", currency: "EUR" })
    ) : (
      <span className="text-muted">—</span>
    );

  // Shared by the desktop table and the mobile cards.
  const rowActions = (service: SerializedService) => (
    <div className="flex items-center justify-end gap-4">
      <button
        type="button"
        onClick={() => setDialog({ mode: "edit", service })}
        title={t("edit")}
        aria-label={t("edit")}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <Pencil size={16} />
      </button>
      <DeleteServiceButton action={deleteServiceAction.bind(null, service._id)} />
    </div>
  );

  return (
    <div>
      <PageHeader
        title={t("title")}
        middle={
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="input"
          />
        }
        action={
          <button
            type="button"
            onClick={() => setDialog({ mode: "create" })}
            className="rounded-md bg-accent-dark px-4 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
          >
            {t("new")}
          </button>
        }
      />
      <p className="mb-6 -mt-2 max-w-2xl text-sm text-muted">{t("intro")}</p>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-8 py-16 text-center">
          <p className="text-sm text-muted">{services.length === 0 ? t("empty") : t("noMatches")}</p>
        </div>
      ) : (
        <>
          <MobileCards
            items={visible}
            getKey={(s) => s._id}
            title={(s) => s.title}
            fields={[
              { label: t("table.price"), render: priceText },
              { label: t("table.appliesTo"), render: (s) => t(`appliesTo.${s.appliesTo}`) },
              {
                label: t("table.notes"),
                render: (s) => <span className="whitespace-pre-line">{s.notes}</span>,
                wide: true,
                hidden: (s) => !s.notes,
              },
            ]}
            actions={rowActions}
          />
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-4 py-3">{t("table.title")}</th>
                  <th className="px-4 py-3">{t("table.appliesTo")}</th>
                  <th className="px-4 py-3 text-right">{t("table.price")}</th>
                  <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((s) => (
                  <tr key={s._id} className="odd:bg-surface even:bg-accent-soft/15">
                    <td className="px-4 py-3 text-foreground">
                      {s.title}
                      {s.notes && (
                        <p className="mt-1 line-clamp-2 max-w-md text-xs whitespace-pre-line text-muted" title={s.notes}>
                          {s.notes}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{t(`appliesTo.${s.appliesTo}`)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap text-foreground tabular-nums">
                      {priceText(s)}
                    </td>
                    <td className="px-4 py-3">{rowActions(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <FormDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.mode === "edit" ? t("editTitle") : t("new")}
      >
        {dialog?.mode === "create" && <ServiceForm action={createServiceAction} mode="create" />}
        {dialog?.mode === "edit" && (
          <ServiceForm
            key={dialog.service._id}
            action={updateServiceAction.bind(null, dialog.service._id)}
            mode="edit"
            initialService={dialog.service}
          />
        )}
      </FormDialog>
    </div>
  );
}

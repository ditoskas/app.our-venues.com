"use client";

import { useTranslations, useFormatter } from "next-intl";
import DeleteLiveEventItemButton from "./DeleteLiveEventItemButton";
import MobileCards from "@/components/MobileCards";
import LiveEventModerationButtons, { LiveEventRestoreButton } from "./LiveEventModerationButtons";
import { deleteLiveEventItemAction, moderateLiveEventItemAction } from "./actions";
import type { LiveEventStatus } from "@/lib/celebrations";

export interface SerializedLiveEventItem {
  id: string;
  imageFilename: string;
  locationLabel: string;
  uploadedByName: string;
  uploadedAt: string;
  title: string;
  description?: string;
  status: LiveEventStatus;
  publishedAt?: string;
}

// Guest photos, moderated here (CLAUDE.md "Live photo moderation"): pending
// ones first (publish / deny), then the published feed (newest publish
// first), then denied ones (restore / delete). No create/edit — guests post
// from the public site.
export default function LiveEventsManager({
  celebrationId,
  items,
  requiresApproval,
}: {
  celebrationId: string;
  items: SerializedLiveEventItem[];
  requiresApproval: boolean;
}) {
  const t = useTranslations("celebrations.liveEvents");

  const byTimeDesc = (key: (i: SerializedLiveEventItem) => string) => (a: SerializedLiveEventItem, b: SerializedLiveEventItem) =>
    key(b).localeCompare(key(a));
  const pending = items.filter((i) => i.status === "pending").sort(byTimeDesc((i) => i.uploadedAt));
  const published = items
    .filter((i) => i.status === "published")
    .sort(byTimeDesc((i) => i.publishedAt ?? i.uploadedAt));
  const denied = items.filter((i) => i.status === "denied").sort(byTimeDesc((i) => i.uploadedAt));

  const moderate = (itemId: string, status: "published" | "denied") =>
    moderateLiveEventItemAction.bind(null, celebrationId, itemId, status);

  if (items.length === 0) {
    return (
      <div>
        <ApprovalNote requiresApproval={requiresApproval} />
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-8 py-16 text-center">
          <p className="text-sm text-muted">{t("empty")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <ApprovalNote requiresApproval={requiresApproval} />

      {pending.length > 0 && (
        <Section title={t("sections.pending", { count: pending.length })} highlight>
          <ItemsTable
            celebrationId={celebrationId}
            items={pending}
            renderActions={(item) => (
              <LiveEventModerationButtons
                onPublish={moderate(item.id, "published")}
                onDeny={moderate(item.id, "denied")}
              />
            )}
          />
        </Section>
      )}

      <Section title={t("sections.published", { count: published.length })}>
        {published.length === 0 ? (
          <p className="text-sm text-muted">{t("noPublished")}</p>
        ) : (
          <ItemsTable
            celebrationId={celebrationId}
            items={published}
            renderActions={(item) => <LiveEventModerationButtons onDeny={moderate(item.id, "denied")} />}
          />
        )}
      </Section>

      {denied.length > 0 && (
        <Section title={t("sections.denied", { count: denied.length })}>
          <ItemsTable
            celebrationId={celebrationId}
            items={denied}
            muted
            renderActions={(item) => <LiveEventRestoreButton onRestore={moderate(item.id, "published")} />}
          />
        </Section>
      )}
    </div>
  );
}

function ApprovalNote({ requiresApproval }: { requiresApproval: boolean }) {
  const t = useTranslations("celebrations.liveEvents");
  return (
    <p className="mb-4 text-xs text-muted">
      {requiresApproval ? t("approvalOn") : t("approvalOff")}
    </p>
  );
}

function Section({ title, highlight = false, children }: { title: string; highlight?: boolean; children: React.ReactNode }) {
  return (
    <section>
      <h2 className={`mb-3 text-sm font-medium tracking-wide uppercase ${highlight ? "text-amber-700" : "text-muted"}`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function ItemsTable({
  celebrationId,
  items,
  renderActions,
  muted = false,
}: {
  celebrationId: string;
  items: SerializedLiveEventItem[];
  renderActions: (item: SerializedLiveEventItem) => React.ReactNode;
  muted?: boolean;
}) {
  const t = useTranslations("celebrations.liveEvents");
  const tCommon = useTranslations("common");
  const format = useFormatter();

  const imageUrl = (item: SerializedLiveEventItem) => `/api/celebrations/${celebrationId}/live-events/${item.id}/image`;

  return (
    <>
    {/* Phones: a card per photo — the photo large, so it can be judged
        before publishing / denying. */}
    <div className={muted ? "opacity-70" : ""}>
      <MobileCards
        items={items}
        getKey={(item) => item.id}
        title={(item) => (
          <>
            <a href={imageUrl(item)} target="_blank" rel="noopener noreferrer" className="mb-3 block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(item)} alt="" className="max-h-72 w-full rounded border border-border object-cover" />
            </a>
            {item.title}
          </>
        )}
        subtitle={(item) => format.dateTime(new Date(item.uploadedAt), { dateStyle: "medium", timeStyle: "short" })}
        fields={[
          { label: t("table.location"), render: (item) => item.locationLabel, wide: true, hidden: (item) => !item.locationLabel },
          { label: t("table.uploadedBy"), render: (item) => item.uploadedByName, wide: true, hidden: (item) => !item.uploadedByName },
          { label: t("table.description"), render: (item) => item.description, wide: true, hidden: (item) => !item.description },
        ]}
        actions={(item) => (
          <div className="flex items-center justify-end gap-4">
            {renderActions(item)}
            <DeleteLiveEventItemButton action={deleteLiveEventItemAction.bind(null, celebrationId, item.id)} />
          </div>
        )}
      />
    </div>
    <div className={`hidden overflow-x-auto rounded-lg border border-border md:block ${muted ? "opacity-70" : ""}`}>
      <table className="data-table w-full min-w-[880px] text-sm">
        <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="px-4 py-3">{t("table.image")}</th>
            <th className="px-4 py-3">{t("table.location")}</th>
            <th className="px-4 py-3">{t("table.uploadedBy")}</th>
            <th className="px-4 py-3">{t("table.uploadedDate")}</th>
            <th className="px-4 py-3">{t("table.title")}</th>
            <th className="px-4 py-3">{t("table.description")}</th>
            <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => (
            <tr key={item.id} className="odd:bg-surface even:bg-accent-soft/15">
              <td className="px-4 py-3">
                {/* Opens full size in a new tab — moderators need to see the photo. */}
                <a
                  href={`/api/celebrations/${celebrationId}/live-events/${item.id}/image`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/celebrations/${celebrationId}/live-events/${item.id}/image`}
                    alt=""
                    className="h-14 w-14 rounded border border-border object-cover"
                  />
                </a>
              </td>
              <td className="px-4 py-3 text-muted">{item.locationLabel}</td>
              <td className="px-4 py-3 text-muted">{item.uploadedByName}</td>
              <td className="px-4 py-3 whitespace-nowrap text-muted">
                {format.dateTime(new Date(item.uploadedAt), { dateStyle: "medium", timeStyle: "short" })}
              </td>
              <td className="px-4 py-3 text-foreground">{item.title}</td>
              <td className="max-w-xs truncate px-4 py-3 text-muted">{item.description}</td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-3">
                  {renderActions(item)}
                  <DeleteLiveEventItemButton action={deleteLiveEventItemAction.bind(null, celebrationId, item.id)} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

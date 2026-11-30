"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { Plus, Pencil, Phone, Mail, Armchair } from "lucide-react";
import FormDialog from "@/components/FormDialog";
import GuestItemForm, { type SerializedGuestItem } from "./GuestItemForm";
import DeleteGuestItemButton from "./DeleteGuestItemButton";
import GuestInviteActions from "./GuestInviteActions";
import AssignGuestTableForm, { type SeatingEventOption } from "./AssignGuestTableForm";
import type { AppLocale } from "@/i18n/routing";
import {
  createGuestItemAction,
  updateGuestItemAction,
  deleteGuestItemAction,
  updateGuestTableAssignmentsAction,
} from "./actions";

// What the Guests tab needs to build each guest's personal message
// (computed server-side in guests/page.tsx).
export interface InviteContext {
  origin: string; // public origin of the permanent link
  guid: string;
  couple: string;
  dates: Record<AppLocale, string>; // the celebration date, per language
  templates: Record<AppLocale, string>; // the invitation text, per language
  invitationImageUrl: string | null; // admin route, for the share sheet
}

type DialogState =
  | { mode: "create" }
  | { mode: "edit"; item: SerializedGuestItem }
  | { mode: "assignTable"; item: SerializedGuestItem }
  | null;

export default function GuestsManager({
  celebrationId,
  items,
  invite,
  seatingEvents,
  eventTitles,
}: {
  celebrationId: string;
  items: SerializedGuestItem[];
  invite: InviteContext;
  // Events with seating and their tables (guests/page.tsx). Empty → no
  // Tables column and no "Assign table" action.
  seatingEvents: SeatingEventOption[];
  // Every event's title by id, for the door check-ins (guests/page.tsx).
  eventTitles: Record<string, string>;
}) {
  const hasSeatingEvents = seatingEvents.length > 0;
  const t = useTranslations("celebrations.guests");
  const tInv = useTranslations("celebrations.invitations");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [onlyNotInvited, setOnlyNotInvited] = useState(false);

  // Fetched once, ahead of any tap: iOS only opens the share sheet directly
  // inside the tap, so the file must already be in memory then.
  const [invitationImage, setInvitationImage] = useState<File | null>(null);
  useEffect(() => {
    if (!invite.invitationImageUrl) return;
    let cancelled = false;
    fetch(invite.invitationImageUrl)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
        setInvitationImage(new File([blob], `invitation.${ext}`, { type: blob.type }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [invite.invitationImageUrl]);

  // Cell content, shared by the desktop table and the mobile cards.
  const rowTint = (item: SerializedGuestItem) =>
    item.confirmationDate ? "bg-emerald-50" : item.deniedDate ? "bg-red-50" : "";

  const contactLinks = (item: SerializedGuestItem) => (
    <div className="flex flex-col gap-1 text-xs">
      {item.phone && (
        <a
          href={`tel:${item.phone}`}
          className="flex items-center gap-1.5 text-muted transition-colors hover:text-accent-dark"
        >
          <Phone size={12} />
          {item.phone}
        </a>
      )}
      {item.email && (
        <a
          href={`mailto:${item.email}`}
          className="flex items-center gap-1.5 break-all text-muted transition-colors hover:text-accent-dark"
        >
          <Mail size={12} className="shrink-0" />
          {item.email}
        </a>
      )}
    </div>
  );

  const rsvpStatus = (item: SerializedGuestItem) =>
    item.confirmationDate ? (
      <span className="font-medium text-emerald-700">
        {t("confirmed")} ·{" "}
        {format.dateTime(new Date(item.confirmationDate), { dateStyle: "medium", timeZone: "UTC" })}
      </span>
    ) : item.deniedDate ? (
      <span className="font-medium text-red-600">
        {t("denied")} · {format.dateTime(new Date(item.deniedDate), { dateStyle: "medium", timeZone: "UTC" })}
      </span>
    ) : (
      <span className="text-muted">—</span>
    );

  const tablesInfo = (item: SerializedGuestItem) =>
    item.tableAssignments?.length ? (
      <div className="flex flex-col gap-1 text-xs text-muted">
        {item.tableAssignments.map((a) => {
          const event = seatingEvents.find((e) => e.id === a.eventId);
          const table = event?.tables.find((tb) => tb.id === a.tableId);
          return (
            <span key={`${a.eventId}-${a.tableId}`}>
              {event?.title ?? "?"}: {table?.code ?? "?"}
            </span>
          );
        })}
      </div>
    ) : (
      <span className="text-muted">—</span>
    );

  // Door check-ins (one per event). The time is shown in the celebration's
  // zone, not the viewer's, so server and browser render the same text.
  const checkInInfo = (item: SerializedGuestItem) =>
    item.attendance?.length ? (
      <div className="flex flex-col gap-1 text-xs">
        {item.attendance.map((a) => (
          <span key={a.eventId} className="text-emerald-700">
            {t("checkIn.entry", {
              event: eventTitles[a.eventId] ?? "?",
              time: format.dateTime(new Date(a.attendedAt), {
                dateStyle: "short",
                timeStyle: "short",
                timeZone: "Europe/Athens",
              }),
              count: a.actualParticipants,
            })}
          </span>
        ))}
      </div>
    ) : (
      <span className="text-muted">—</span>
    );

  const inviteStatus = (item: SerializedGuestItem) =>
    item.invitedAt ? (
      <div className="flex flex-col gap-0.5">
        <span className="text-foreground">
          {tInv("sentVia", {
            date: format.dateTime(new Date(item.invitedAt), { dateStyle: "medium" }),
            via: tInv(`channels.${item.invitedVia ?? "share"}`),
          })}
          {(item.inviteCount ?? 0) > 1 && ` (×${item.inviteCount})`}
        </span>
        {item.inviteOpenedAt && (
          <span className="text-emerald-700">
            {tInv("openedOn", { date: format.dateTime(new Date(item.inviteOpenedAt), { dateStyle: "medium" }) })}
          </span>
        )}
      </div>
    ) : (
      <span className="text-muted">{tInv("notSent")}</span>
    );

  const rowActions = (item: SerializedGuestItem) => (
    <div className="flex flex-wrap items-center justify-end gap-4">
      <GuestInviteActions
        celebrationId={celebrationId}
        guest={item}
        invite={invite}
        invitationImage={invitationImage}
      />
      <span className="h-4 w-px bg-border" aria-hidden />
      {hasSeatingEvents && (
        <button
          type="button"
          onClick={() => setDialog({ mode: "assignTable", item })}
          disabled={!!item.deniedDate}
          title={item.deniedDate ? t("assignTable.deniedTooltip") : t("assignTable.action")}
          aria-label={item.deniedDate ? t("assignTable.deniedTooltip") : t("assignTable.action")}
          className="text-muted transition-colors hover:text-accent-dark disabled:cursor-not-allowed disabled:opacity-30"
        >
          <Armchair size={16} />
        </button>
      )}
      <button
        type="button"
        onClick={() => setDialog({ mode: "edit", item })}
        title={t("edit")}
        aria-label={t("edit")}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <Pencil size={16} />
      </button>
      <DeleteGuestItemButton action={deleteGuestItemAction.bind(null, celebrationId, item.id)} />
    </div>
  );

  const notInvitedCount = items.filter((i) => !i.invitedAt).length;
  const visible = useMemo(
    () => (onlyNotInvited ? items.filter((i) => !i.invitedAt) : items),
    [items, onlyNotInvited]
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={onlyNotInvited}
            onChange={(e) => setOnlyNotInvited(e.target.checked)}
          />
          {tInv("filterNotInvited", { count: notInvitedCount })}
        </label>
        <button
          type="button"
          onClick={() => setDialog({ mode: "create" })}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent-dark px-4 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
        >
          <Plus size={16} />
          {t("add")}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-8 py-16 text-center">
          <p className="text-sm text-muted">{t("empty")}</p>
        </div>
      ) : (
        <>
        {/* Phones: one card per guest, everything visible, scrolling only up
            and down. */}
        <ul className="flex flex-col gap-4 md:hidden">
          {visible.map((item) => (
            <li key={item.id} className={`rounded-lg border border-border p-4 ${rowTint(item) || "bg-surface"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="font-medium text-foreground">{item.name}</span>
                <span className="text-xs">{rsvpStatus(item)}</span>
              </div>
              <div className="mt-2">{contactLinks(item)}</div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs tracking-wide text-muted uppercase">{t("table.expectedAttendees")}</dt>
                  <dd className="text-foreground">{item.expectedAttendees ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs tracking-wide text-muted uppercase">{t("table.confirmedAttendees")}</dt>
                  <dd className="text-foreground">{item.confirmedAttendees ?? "—"}</dd>
                </div>
                {hasSeatingEvents && (
                  <div className="col-span-2">
                    <dt className="text-xs tracking-wide text-muted uppercase">{t("table.tables")}</dt>
                    <dd>{tablesInfo(item)}</dd>
                  </div>
                )}
                <div className="col-span-2">
                  <dt className="text-xs tracking-wide text-muted uppercase">{t("table.checkIn")}</dt>
                  <dd>{checkInInfo(item)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs tracking-wide text-muted uppercase">{tInv("column")}</dt>
                  <dd className="text-xs">{inviteStatus(item)}</dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-border pt-3">{rowActions(item)}</div>
            </li>
          ))}
        </ul>

        <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
          <table className="data-table w-full min-w-[1250px] text-sm">
            <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-3">{t("table.name")}</th>
                <th className="px-4 py-3">{t("table.communication")}</th>
                <th className="px-4 py-3">{t("table.expectedAttendees")}</th>
                <th className="px-4 py-3">{t("table.confirmedAttendees")}</th>
                <th className="px-4 py-3">{t("table.confirmationDate")}</th>
                {hasSeatingEvents && <th className="px-4 py-3">{t("table.tables")}</th>}
                <th className="px-4 py-3">{t("table.checkIn")}</th>
                <th className="px-4 py-3">{tInv("column")}</th>
                <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((item) => (
                <tr
                  key={item.id}
                  className={
                    item.confirmationDate
                      ? "bg-emerald-50"
                      : item.deniedDate
                        ? "bg-red-50"
                        : "odd:bg-surface even:bg-accent-soft/15"
                  }
                >
                  <td className="px-4 py-3 text-foreground">{item.name}</td>
                  <td className="px-4 py-3">{contactLinks(item)}</td>
                  <td className="px-4 py-3 text-muted">{item.expectedAttendees}</td>
                  <td className="px-4 py-3 text-muted">{item.confirmedAttendees}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{rsvpStatus(item)}</td>
                  {hasSeatingEvents && <td className="px-4 py-3">{tablesInfo(item)}</td>}
                  <td className="px-4 py-3 whitespace-nowrap">{checkInInfo(item)}</td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{inviteStatus(item)}</td>
                  <td className="px-4 py-3">{rowActions(item)}</td>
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
        title={
          dialog?.mode === "edit"
            ? t("editTitle")
            : dialog?.mode === "assignTable"
              ? t("assignTable.title", { name: dialog.item.name })
              : t("newTitle")
        }
      >
        {dialog?.mode === "create" && (
          <GuestItemForm
            action={createGuestItemAction.bind(null, celebrationId)}
            mode="create"
          />
        )}
        {dialog?.mode === "edit" && (
          <GuestItemForm
            key={dialog.item.id}
            action={updateGuestItemAction.bind(null, celebrationId, dialog.item.id)}
            mode="edit"
            initialItem={dialog.item}
          />
        )}
        {dialog?.mode === "assignTable" && (
          <AssignGuestTableForm
            key={dialog.item.id}
            action={updateGuestTableAssignmentsAction.bind(null, celebrationId, dialog.item.id)}
            events={seatingEvents}
            initialAssignments={dialog.item.tableAssignments ?? []}
          />
        )}
      </FormDialog>
    </div>
  );
}

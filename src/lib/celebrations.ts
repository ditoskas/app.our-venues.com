import { Collection, ObjectId } from "mongodb";
import { randomUUID } from "node:crypto";
import { getDb } from "./mongodb";
import type { AppLocale } from "@/i18n/routing";
import { defaultTodos } from "./defaultTodos";

export const CELEBRATIONS_COLLECTION = "Celebrations";

export type CelebrationType = "Marriage" | "Christening";

// Christening only: picks the public site's palette (boy / girl; unset =
// neutral christening palette). See CLAUDE.md "Christening themes".
export type ChildGender = "Boy" | "Girl";
export const CHILD_GENDERS: ChildGender[] = ["Boy", "Girl"];

// Who the celebration is about, for headers, link previews and the
// invitation message's {couple}: the couple's first names for a wedding, the
// child's name for a Christening (the parents' names until it's set).
export function celebrationDisplayName(
  celebration: Pick<Celebration, "type" | "husband" | "wife" | "childName">
): string {
  if (celebration.type === "Christening" && celebration.childName) return celebration.childName;
  return `${celebration.husband.firstName} & ${celebration.wife.firstName}`;
}

// Guest-facing free text that can be translated into any of the app's
// locales (see i18n/routing.ts) — only present languages are stored, so a
// field with just `{ el: "..." }` simply hasn't been translated yet. `el`
// is treated as the primary/required language wherever one of these fields
// itself is required (see readLocalizedText() in the View page's
// actions.ts). Not used for admin-only fields like Celebration.title.
export type LocalizedText = Partial<Record<AppLocale, string>>;

// Which locales a celebration's guest-facing content (see LocalizedText
// above) is being translated into — set from the Celebration Info tab's
// "Active Languages" checkboxes. `el` is always included (see
// DEFAULT_ACTIVE_LANGUAGES/getActiveLanguages below) since it's the
// primary language required fields fall back to; `en`/`ru` are opt-in per
// celebration. Purely a UI concern (which LocalizedField tabs are offered
// for editing) — it doesn't delete or hide any language's already-saved
// text, so re-activating a language later shows whatever was last saved
// for it.
export const DEFAULT_ACTIVE_LANGUAGES: AppLocale[] = ["el"];

export function getActiveLanguages(celebration: Celebration): AppLocale[] {
  return celebration.activeLanguages?.length
    ? celebration.activeLanguages
    : DEFAULT_ACTIVE_LANGUAGES;
}

export interface Spouse {
  firstName: string;
  lastName: string;
  email?: string;
  mobile?: string;
}

export interface TimelineItem {
  id: string;
  title: LocalizedText;
  description?: LocalizedText;
  date?: Date;
  imageFilename?: string;
}

// One shape/piece in an event's seating layout (EventItem.seatingLayout): a
// round or rectangular table (has `code` + `maxPeople`, no `label`) or a
// free-standing placeholder like "Music Band"/"Dance Floor" (has `label`, no
// `code`/`maxPeople`). x/y/width/height are pixels on the layout editor's
// canvas, top-left origin — a rough visual floor plan, not a scale drawing.
export type SeatingElementType = "table-circle" | "table-rect" | "placeholder";

export interface SeatingLayoutElement {
  id: string;
  type: SeatingElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  code?: string;
  maxPeople?: number;
  label?: string;
}

export interface EventItem {
  id: string;
  title: LocalizedText;
  description?: LocalizedText;
  area?: string;
  date?: Date;
  city?: string;
  address?: string;
  postCode?: string;
  country?: string;
  mapLat?: number;
  mapLng?: number;
  // Opts the event into seating: the Events tab offers "Configure layout"
  // (the table designer) and the public Reception Seating page lists it.
  // Unset = false.
  hasSeating?: boolean;
  // Saved only from the layout editor (updateEventSeatingLayout); the event
  // form keeps it untouched (updateEventItem preserves it).
  seatingLayout?: SeatingLayoutElement[];
}

export type InviteChannel = "whatsapp" | "viber" | "share";

// A guest's check-in at one event (door check-in page, lib/checkin.ts).
export interface GuestAttendance {
  attendedAt: Date; // when the guest was checked in (device time)
  actualParticipants: number; // how many actually came
  recordedAt: Date; // when the server received it (sync time)
}

// A guest's table for one event (at most one per eventId). tableId points at
// a SeatingLayoutElement.id of that event; a stale reference (table deleted)
// simply stops resolving to a table.
export interface GuestTableAssignment {
  eventId: string;
  tableId: string;
}

export interface GuestItem {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  expectedAttendees?: number;
  confirmedAttendees?: number;
  confirmationDate?: Date;
  deniedDate?: Date;
  // Language the invitation message is written in for this guest (defaults
  // to "el"). Admin-editable in the guest form.
  locale?: AppLocale;
  // --- Invitations (lib/guestInvites.ts) — system-managed, never set from
  // the guest form; updateGuestItem() preserves them. ---
  // Secret per-guest code in the personal invitation link
  // (/celebrations/{guid}?invite=…); opening it signs the guest in.
  inviteToken?: string;
  invitedAt?: Date; // last time an invitation was sent
  invitedVia?: InviteChannel;
  inviteCount?: number; // how many times it was sent (resends included)
  inviteOpenedAt?: Date; // first time the guest opened their personal link
  // Seating (Guests tab → "Assign table"); preserved by updateGuestItem().
  tableAssignments?: GuestTableAssignment[];
  // Check-in per event, keyed by EventItem.id (only the latest check-in per
  // event is kept — see lib/checkin.ts). Preserved by updateGuestItem().
  attendance?: Record<string, GuestAttendance>;
}

// Seats a guest's party takes at a table: confirmed attendees once they've
// RSVP'd, else expected attendees, else 1.
export function guestSeatCount(guest: GuestItem): number {
  return guest.confirmedAttendees ?? guest.expectedAttendees ?? 1;
}

// Seats reserved at one table for one event — derived from the guests'
// assignments, never stored, so it can't drift from the guest list.
export function getTableReservedSeats(guests: GuestItem[], eventId: string, tableId: string): number {
  return guests
    .filter((g) => g.tableAssignments?.some((a) => a.eventId === eventId && a.tableId === tableId))
    .reduce((sum, g) => sum + guestSeatCount(g), 0);
}

// Fields of a GuestItem that the guest form and the RSVP route never carry
// (written only by the invitation flow and the seating assignment), so
// updateGuestItem() must keep them.
export const GUEST_INVITE_FIELDS = [
  "inviteToken",
  "invitedAt",
  "invitedVia",
  "inviteCount",
  "inviteOpenedAt",
  "tableAssignments",
  "attendance",
] as const;

// A guest-submitted photo from the "Live Events" tab — `eventId` points at
// one of this celebration's own `EventItem`s (the "location" is a closed
// set: wherever the celebration actually has an event, not free text) and
// `uploadedByGuestId` at one of its `GuestItem`s. Both are plain string
// references, not populated objects — resolved to a display label by
// whichever page reads them (see live-events/page.tsx), same as every
// other id-reference in this file. No LocalizedText here: unlike
// Events/Timeline copy (curated by the admin), title/description on a
// live upload are free text as the uploader typed it, in whatever single
// language they used.
// Moderation of guest photos (CLAUDE.md "Live photo moderation"). "pending"
// waits for the couple/professional to publish or deny it in the admin Live
// Events tab; only "published" photos reach the public feed. "denied" is kept
// (not deleted) so the admin can still restore or delete it. Items from
// before moderation have no status and count as published.
export type LiveEventStatus = "pending" | "published" | "denied";

export interface LiveEventItem {
  id: string;
  eventId: string;
  imageFilename: string;
  uploadedByGuestId: string;
  uploadedAt: Date;
  title: string;
  description?: string;
  status?: LiveEventStatus;
  // When it became published (immediately, or when a moderator approved it).
  publishedAt?: Date;
}

export function liveEventStatus(item: Pick<LiveEventItem, "status">): LiveEventStatus {
  return item.status ?? "published";
}

// Default true: a celebration needs approval unless it opts out.
export function isLiveEventConfirmationRequired(
  celebration: Pick<Celebration, "isConfirmationRequiredOnLiveEvents">
): boolean {
  return celebration.isConfirmationRequiredOnLiveEvents ?? true;
}

// An internal to-do for the celebration's planning (Todo tab) — admin-only,
// never exposed on the public API, so plain single-language strings rather
// than LocalizedText. `completedAt` unset = still open.
export interface TodoItem {
  id: string;
  title: string;
  description?: string;
  scheduleAt?: Date;
  completedAt?: Date;
  price?: number; // EUR, 2 decimals; the Todo tab shows the total
  // Email the couple 1 day and 1 hour before scheduleAt (the worker's
  // TodoRemindersJob, every minute). Only for open todos with a date.
  remind?: boolean;
  // Written by the worker when each reminder went out (so it's sent once);
  // cleared by the app when the date changes or reminders are turned back on.
  remindersSent?: { day?: Date; hour?: Date };
}

// One service the professional provides for this celebration (Cost analysis
// tab). Title and list price are copied from the service when it's picked, so
// the record (and the dashboard) survives the service being renamed, repriced
// or deleted; `price` is what was actually agreed with the customer (EUR).
export interface CostAnalysisItem {
  serviceId: string;
  title: string;
  listPrice?: number;
  price: number;
}

export interface Celebration {
  _id: ObjectId;
  guid: string;
  title: string;
  type: CelebrationType;
  professionalId: string;
  husband: Spouse;
  wife: Spouse;
  childGender?: ChildGender;
  // Base color of the public site's palette ("#rrggbb", any type); unset =
  // the type/gender default. lib/theme.ts builds the palette from it.
  themeColor?: string;
  // Public site cover (hero) text colors ("#rrggbb"); unset = the hero's
  // usual colors. Date: the heart/sparkles icon + the date line. Info: every
  // other text on the cover (names, headline, quote, scroll hint).
  heroDateColor?: string;
  heroInfoColor?: string;
  // Christening only: the baby's name, shown on the public site instead of
  // the parents' names (celebrationDisplayName()).
  childName?: string;
  celebrationDate?: Date;
  headline?: LocalizedText;
  quote?: LocalizedText;
  countdownParagraph?: LocalizedText;
  // Christening only: free text about the godparent(s), translatable.
  godparentInfo?: LocalizedText;
  heroBackgroundFilename?: string;
  invitationFilename?: string;
  activeLanguages?: AppLocale[];
  maxGuestsPerInvitation?: number;
  showMaxGuests?: boolean;
  showSeating?: boolean;
  showLive?: boolean;
  showReservation?: boolean;
  isSitePublic?: boolean;
  // Guest Live photos start "pending" until approved (default true, see
  // isLiveEventConfirmationRequired()).
  isConfirmationRequiredOnLiveEvents?: boolean;
  storyTitle?: LocalizedText;
  storySubtitle?: LocalizedText;
  storyParagraph?: LocalizedText;
  timeline?: TimelineItem[];
  events?: EventItem[];
  guests?: GuestItem[];
  liveEvents?: LiveEventItem[];
  todos?: TodoItem[];
  // Root / the owning Professional only — never shown to the Couple.
  costAnalysis?: CostAnalysisItem[];
  // Invitation message per language, with {name} {couple} {date} {link}
  // placeholders (lib/invitationMessage.ts). Unset languages use the default.
  invitationMessage?: LocalizedText;
  // Secret for the staff check-in link (…/checkin?key=…), generated from the
  // Events tab; unset = only logged-in users can open check-in.
  checkinKey?: string;
  // This celebration's own upload cap, in MB, set by Root/the owning
  // Professional (never a Couple). Unset = no own cap: it just shares the
  // professional's total. Either way its files also count toward that
  // total, which is enforced separately (lib/uploads.ts assertStorageQuota).
  storageQuotaMB?: number;
  // Archiving (see CLAUDE.md "Archiving"). archiveRequestedAt is set by the
  // app when someone clicks Archive and locks the celebration from then on;
  // the worker (worker.app-our-venues.com) sets archivedAt + archiveKey +
  // archiveSizeBytes when the zip is ready, archiveError when an attempt
  // fails, and s3PurgedAt when it deleted the files (and the zip) after the
  // retention period.
  archiveRequestedAt?: Date;
  archiveRequestedBy?: string;
  archivedAt?: Date;
  archiveKey?: string;
  archiveSizeBytes?: number;
  archiveError?: string;
  s3PurgedAt?: Date;
  createdAt: Date;
}

// Archived, or being archived: no more changes from the admin or the public
// site (RSVPs, check-ins, live photos). Only viewing and downloading remain.
export function isCelebrationLocked(
  celebration: Pick<Celebration, "archiveRequestedAt" | "archivedAt">
): boolean {
  return !!(celebration.archiveRequestedAt || celebration.archivedAt);
}

export type ArchiveStatus = "none" | "pending" | "failed" | "archived" | "purged";

export function archiveStatus(celebration: Celebration): ArchiveStatus {
  if (celebration.s3PurgedAt) return "purged";
  if (celebration.archivedAt) return "archived";
  if (celebration.archiveError) return "failed";
  if (celebration.archiveRequestedAt) return "pending";
  return "none";
}

export interface CelebrationInput {
  title: string;
  type: CelebrationType;
  professionalId: string;
  husband: Spouse;
  wife: Spouse;
  storageQuotaMB?: number;
}

// Fields edited from the View page's "Celebration Info" tab — kept separate
// from CelebrationInput (the create/edit dialog's title/type/professional/
// spouses) since they're saved independently and don't touch each other.
export interface CelebrationInfoInput {
  title: string;
  childGender?: ChildGender; // only kept on a Christening
  themeColor?: string; // "#rrggbb"; undefined = type/gender default
  heroDateColor?: string; // "#rrggbb"; undefined = the hero's usual color
  heroInfoColor?: string; // "#rrggbb"; undefined = the hero's usual color
  childName?: string; // only kept on a Christening
  celebrationDate?: Date;
  headline?: LocalizedText;
  quote?: LocalizedText;
  countdownParagraph?: LocalizedText;
  godparentInfo?: LocalizedText; // only kept on a Christening
  activeLanguages: AppLocale[];
  maxGuestsPerInvitation?: number;
  showMaxGuests: boolean;
  showSeating: boolean;
  showLive: boolean;
  showReservation: boolean;
  isSitePublic: boolean;
  isConfirmationRequiredOnLiveEvents: boolean;
}

// Fields edited from the View page's "Story" tab — the narrative fields,
// separate from the timeline list below.
export interface CelebrationStoryInput {
  storyTitle?: LocalizedText;
  storySubtitle?: LocalizedText;
  storyParagraph?: LocalizedText;
}

async function celebrationsCollection(): Promise<Collection<Celebration>> {
  const db = await getDb();
  return db.collection<Celebration>(CELEBRATIONS_COLLECTION);
}

export async function ensureCelebrationIndexes(): Promise<void> {
  const col = await celebrationsCollection();
  await col.createIndex({ guid: 1 }, { unique: true });
}

export async function listCelebrations(): Promise<Celebration[]> {
  const col = await celebrationsCollection();
  return col.find().sort({ title: 1 }).toArray();
}

export async function getCelebrationById(id: string): Promise<Celebration | null> {
  const col = await celebrationsCollection();
  return col.findOne({ _id: new ObjectId(id) });
}

// The public identifier — used by the /api/public/** routes instead of the
// Mongo _id, which is never exposed outside the authenticated admin app.
export async function getCelebrationByGuid(guid: string): Promise<Celebration | null> {
  const col = await celebrationsCollection();
  return col.findOne({ guid });
}

export async function createCelebration(input: CelebrationInput): Promise<Celebration> {
  const { storageQuotaMB, ...rest } = input;
  const doc: Omit<Celebration, "_id"> = {
    ...rest,
    // New celebrations take RSVPs by default; untick "Show Reservation" in
    // Celebration Info to hide the public Reservation page.
    showReservation: true,
    // The starting checklist for its type (docs/default-todo-list-items*.md).
    todos: defaultTodos(rest.type),
    ...(storageQuotaMB !== undefined ? { storageQuotaMB } : {}),
    guid: randomUUID(),
    activeLanguages: DEFAULT_ACTIVE_LANGUAGES,
    createdAt: new Date(),
  };
  const col = await celebrationsCollection();
  const result = await col.insertOne(doc as Celebration);
  return { ...doc, _id: result.insertedId } as Celebration;
}

// An empty quota removes the field (back to sharing the professional's
// total) rather than storing null.
export async function updateCelebration(id: string, input: CelebrationInput): Promise<void> {
  const { storageQuotaMB, ...rest } = input;
  const set: Record<string, unknown> = { ...rest };
  const unset: Record<string, ""> = {};
  if (storageQuotaMB !== undefined) set.storageQuotaMB = storageQuotaMB;
  else unset.storageQuotaMB = "";
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: set, $unset: unset });
}

// Fields edited from the View page's "Couple Info" tab — husband/wife only,
// leaves title/type/professionalId/info fields untouched.
export async function updateCelebrationCouple(
  id: string,
  input: { husband: Spouse; wife: Spouse }
): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: input });
}

export async function updateCelebrationInfo(
  id: string,
  input: CelebrationInfoInput
): Promise<void> {
  const set: Partial<Celebration> = {
    title: input.title,
    activeLanguages: input.activeLanguages,
    showMaxGuests: input.showMaxGuests,
    showSeating: input.showSeating,
    showLive: input.showLive,
    showReservation: input.showReservation,
    isSitePublic: input.isSitePublic,
    isConfirmationRequiredOnLiveEvents: input.isConfirmationRequiredOnLiveEvents,
  };
  const unset: Partial<Record<
    "celebrationDate" | "headline" | "quote" | "countdownParagraph" | "maxGuestsPerInvitation" | "childGender" | "childName" | "godparentInfo" | "themeColor" | "heroDateColor" | "heroInfoColor",
    ""
  >> = {};

  if (input.childGender !== undefined) set.childGender = input.childGender;
  else unset.childGender = "";
  if (input.childName !== undefined) set.childName = input.childName;
  else unset.childName = "";
  if (input.themeColor !== undefined) set.themeColor = input.themeColor;
  else unset.themeColor = "";
  if (input.heroDateColor !== undefined) set.heroDateColor = input.heroDateColor;
  else unset.heroDateColor = "";
  if (input.heroInfoColor !== undefined) set.heroInfoColor = input.heroInfoColor;
  else unset.heroInfoColor = "";

  if (input.celebrationDate !== undefined) set.celebrationDate = input.celebrationDate;
  else unset.celebrationDate = "";

  if (input.headline) set.headline = input.headline;
  else unset.headline = "";

  if (input.quote) set.quote = input.quote;
  else unset.quote = "";

  if (input.countdownParagraph) set.countdownParagraph = input.countdownParagraph;
  else unset.countdownParagraph = "";
  if (input.godparentInfo) set.godparentInfo = input.godparentInfo;
  else unset.godparentInfo = "";

  if (input.maxGuestsPerInvitation !== undefined) set.maxGuestsPerInvitation = input.maxGuestsPerInvitation;
  else unset.maxGuestsPerInvitation = "";

  const col = await celebrationsCollection();
  await col.updateOne(
    { _id: new ObjectId(id) },
    Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set }
  );
}

// Separate from updateCelebrationInfo() the same way setProfessionalLogo()
// is separate from updateProfessional() — the filename is only known after
// the file has actually been written to disk (see the Server Action), so
// it can't be part of the plain CelebrationInfoInput $set/$unset above.
export async function setCelebrationHeroBackground(id: string, filename: string): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { heroBackgroundFilename: filename } });
}

// Same reasoning as setCelebrationHeroBackground above — the filename is
// only known after the file's been written to disk.
export async function setCelebrationInvitation(id: string, filename: string): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { invitationFilename: filename } });
}

export async function updateCelebrationStory(
  id: string,
  input: CelebrationStoryInput
): Promise<void> {
  const set: Partial<Celebration> = {};
  const unset: Partial<Record<"storyTitle" | "storySubtitle" | "storyParagraph", "">> = {};

  if (input.storyTitle) set.storyTitle = input.storyTitle;
  else unset.storyTitle = "";

  if (input.storySubtitle) set.storySubtitle = input.storySubtitle;
  else unset.storySubtitle = "";

  if (input.storyParagraph) set.storyParagraph = input.storyParagraph;
  else unset.storyParagraph = "";

  const col = await celebrationsCollection();
  await col.updateOne(
    { _id: new ObjectId(id) },
    Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set }
  );
}

async function setCelebrationTimeline(id: string, timeline: TimelineItem[]): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { timeline } });
}

// Timeline items live as a plain array on the Celebration document (not
// their own collection) — small, per-celebration lists, so add/update/delete
// all read-modify-write the whole array rather than using Mongo's
// positional array operators. Simple and correct at this scale; revisit
// only if timelines grow large enough for that to matter.
export async function addTimelineItem(
  id: string,
  item: Omit<TimelineItem, "id">
): Promise<TimelineItem> {
  const celebration = await getCelebrationById(id);
  const newItem: TimelineItem = { id: new ObjectId().toString(), ...item };
  await setCelebrationTimeline(id, [...(celebration?.timeline ?? []), newItem]);
  return newItem;
}

export async function updateTimelineItem(
  id: string,
  itemId: string,
  item: Omit<TimelineItem, "id">
): Promise<void> {
  const celebration = await getCelebrationById(id);
  const timeline = (celebration?.timeline ?? []).map((existing) =>
    existing.id === itemId ? { id: itemId, ...item } : existing
  );
  await setCelebrationTimeline(id, timeline);
}

export async function deleteTimelineItem(id: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(id);
  const timeline = (celebration?.timeline ?? []).filter((item) => item.id !== itemId);
  await setCelebrationTimeline(id, timeline);
}

async function setCelebrationEvents(id: string, events: EventItem[]): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { events } });
}

// Same read-modify-write-the-whole-array approach as the timeline above —
// see that comment for why.
export async function addEventItem(
  id: string,
  item: Omit<EventItem, "id">
): Promise<EventItem> {
  const celebration = await getCelebrationById(id);
  const newItem: EventItem = { id: new ObjectId().toString(), ...item };
  await setCelebrationEvents(id, [...(celebration?.events ?? []), newItem]);
  return newItem;
}

export async function updateEventItem(
  id: string,
  itemId: string,
  item: Omit<EventItem, "id">
): Promise<void> {
  const celebration = await getCelebrationById(id);
  // The event form doesn't carry the seating layout — keep it.
  const events = (celebration?.events ?? []).map((existing) =>
    existing.id === itemId
      ? {
          ...(existing.seatingLayout ? { seatingLayout: existing.seatingLayout } : {}),
          ...item,
          id: itemId,
        }
      : existing
  );
  await setCelebrationEvents(id, events);
}

// Saves an event's whole seating layout (from the layout editor). Atomic,
// touches only that event's seatingLayout.
export async function updateEventSeatingLayout(
  id: string,
  eventId: string,
  elements: SeatingLayoutElement[]
): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne(
    { _id: new ObjectId(id) },
    { $set: { "events.$[e].seatingLayout": elements } },
    { arrayFilters: [{ "e.id": eventId }] }
  );
}

// Replaces one guest's table assignments. Atomic, touches only that field.
export async function updateGuestTableAssignments(
  id: string,
  guestId: string,
  assignments: GuestTableAssignment[]
): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne(
    { _id: new ObjectId(id) },
    assignments.length
      ? { $set: { "guests.$[g].tableAssignments": assignments } }
      : { $unset: { "guests.$[g].tableAssignments": "" } },
    { arrayFilters: [{ "g.id": guestId }] }
  );
}

// Public sign-in: saves the email a guest verified (access/confirm) — only
// when the guest still has none, so it never overwrites an address an admin
// entered. Returns whether it was saved.
export async function setGuestEmailIfMissing(id: string, guestId: string, email: string): Promise<boolean> {
  const col = await celebrationsCollection();
  const res = await col.updateOne(
    { _id: new ObjectId(id) },
    { $set: { "guests.$[g].email": email } },
    { arrayFilters: [{ "g.id": guestId, $or: [{ "g.email": { $exists: false } }, { "g.email": "" }, { "g.email": null }] }] }
  );
  return res.modifiedCount > 0;
}

export async function deleteEventItem(id: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(id);
  const events = (celebration?.events ?? []).filter((item) => item.id !== itemId);
  await setCelebrationEvents(id, events);
}

async function setCelebrationGuests(id: string, guests: GuestItem[]): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { guests } });
}

// Same read-modify-write-the-whole-array approach as timeline/events above.
export async function addGuestItem(
  id: string,
  item: Omit<GuestItem, "id">
): Promise<GuestItem> {
  const celebration = await getCelebrationById(id);
  const newItem: GuestItem = { id: new ObjectId().toString(), ...item };
  await setCelebrationGuests(id, [...(celebration?.guests ?? []), newItem]);
  return newItem;
}

// Replaces the guest's own fields wholesale (callers pass the complete set —
// the RSVP route relies on that to clear confirmationDate vs. deniedDate),
// but always keeps the invitation fields, which neither the guest form nor
// the RSVP route carry.
export async function updateGuestItem(
  id: string,
  itemId: string,
  item: Omit<GuestItem, "id">
): Promise<void> {
  const celebration = await getCelebrationById(id);
  const guests = (celebration?.guests ?? []).map((existing) => {
    if (existing.id !== itemId) return existing;
    const kept: Partial<GuestItem> = {};
    for (const key of GUEST_INVITE_FIELDS) {
      if (existing[key] !== undefined) (kept as Record<string, unknown>)[key] = existing[key];
    }
    return { ...kept, ...item, id: itemId };
  });
  await setCelebrationGuests(id, guests);
}

export async function deleteGuestItem(id: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(id);
  const guests = (celebration?.guests ?? []).filter((item) => item.id !== itemId);
  await setCelebrationGuests(id, guests);
}

async function setCelebrationLiveEvents(id: string, liveEvents: LiveEventItem[]): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { liveEvents } });
}

// Same read-modify-write-the-whole-array approach as timeline/events/guests
// above. No updateLiveEventItem() — the Live Events tab is add(seed-only,
// no admin form)/delete, never edit (see CLAUDE.md "Celebrations" →
// "Live Events tab").
// Atomic $push (not read-modify-write like the other list helpers): guests
// post Live Events photos concurrently from the public site, and two
// simultaneous read-modify-writes would drop one of them.
export async function addLiveEventItem(
  id: string,
  item: Omit<LiveEventItem, "id">
): Promise<LiveEventItem> {
  const newItem: LiveEventItem = { id: new ObjectId().toString(), ...item };
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $push: { liveEvents: newItem } });
  return newItem;
}

// Moderation: one atomic positional update, so a guest posting at the same
// moment never loses their photo (no read-modify-write of the array).
// Publishing stamps publishedAt; denying keeps the record.
export async function setLiveEventItemStatus(
  id: string,
  itemId: string,
  status: Exclude<LiveEventStatus, "pending">
): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne(
    { _id: new ObjectId(id), "liveEvents.id": itemId },
    status === "published"
      ? { $set: { "liveEvents.$.status": status, "liveEvents.$.publishedAt": new Date() } }
      : { $set: { "liveEvents.$.status": status }, $unset: { "liveEvents.$.publishedAt": "" } }
  );
}

export async function deleteLiveEventItem(id: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(id);
  const liveEvents = (celebration?.liveEvents ?? []).filter((item) => item.id !== itemId);
  await setCelebrationLiveEvents(id, liveEvents);
}

// Starts archiving: sets archiveRequestedAt once (atomic, so two clicks
// can't both win) and clears a previous attempt's error. Returns false if the
// celebration was already requested/archived (a retry after a failure just
// re-enqueues the job; see archiveCelebrationAction).
export async function requestCelebrationArchive(id: string, userId: string): Promise<boolean> {
  const col = await celebrationsCollection();
  const res = await col.updateOne(
    { _id: new ObjectId(id), archiveRequestedAt: { $exists: false }, archivedAt: { $exists: false } },
    { $set: { archiveRequestedAt: new Date(), archiveRequestedBy: userId } }
  );
  return res.modifiedCount === 1;
}

export async function setCelebrationArchiveError(id: string, error: string | null): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne(
    { _id: new ObjectId(id) },
    error === null ? { $unset: { archiveError: "" } } : { $set: { archiveError: error } }
  );
}

export async function deleteCelebration(id: string): Promise<void> {
  const col = await celebrationsCollection();
  await col.deleteOne({ _id: new ObjectId(id) });
}

// The whole selection is saved at once from the Cost analysis tab.
// What the professional gets for the celebration: the agreed prices of the
// services picked in its Cost analysis (EUR). Feeds the dashboard's income
// chart (replaced the old hand-typed Celebration.price).
export function celebrationIncome(celebration: Pick<Celebration, "costAnalysis">): number {
  return (celebration.costAnalysis ?? []).reduce((sum, item) => sum + item.price, 0);
}

export async function setCelebrationCostAnalysis(id: string, items: CostAnalysisItem[]): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { costAnalysis: items } });
}

async function setCelebrationTodos(id: string, todos: TodoItem[]): Promise<void> {
  const col = await celebrationsCollection();
  await col.updateOne({ _id: new ObjectId(id) }, { $set: { todos } });
}

// Same read-modify-write-the-whole-array approach as timeline/events/guests.
export async function addTodoItem(id: string, item: Omit<TodoItem, "id">): Promise<TodoItem> {
  const celebration = await getCelebrationById(id);
  const newItem: TodoItem = { id: new ObjectId().toString(), ...item };
  await setCelebrationTodos(id, [...(celebration?.todos ?? []), newItem]);
  return newItem;
}

export async function updateTodoItem(
  id: string,
  itemId: string,
  item: Omit<TodoItem, "id">
): Promise<void> {
  const celebration = await getCelebrationById(id);
  const todos = (celebration?.todos ?? []).map((existing) =>
    existing.id === itemId ? { ...item, id: itemId } : existing
  );
  await setCelebrationTodos(id, todos);
}

export async function deleteTodoItem(id: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(id);
  const todos = (celebration?.todos ?? []).filter((item) => item.id !== itemId);
  await setCelebrationTodos(id, todos);
}

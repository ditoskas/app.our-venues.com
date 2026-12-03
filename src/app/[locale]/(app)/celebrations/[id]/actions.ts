"use server";

import { canAccessCelebration } from "@/lib/celebrationAccess";
import {
  canReserveSubdomain,
  followCelebrationChange,
  getCelebrationSubdomain,
  isSubdomainAvailable,
  releaseSubdomain,
  reserveSubdomain,
} from "@/lib/subdomainReservations";
import {
  domainForType,
  normalizeLabel,
  reservationPeriod,
  validateLabel,
  type LabelError,
} from "@/lib/siteDomains";
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import {
  getCelebrationById,
  updateCelebrationInfo,
  setCelebrationHeroBackground,
  setCelebrationInvitation,
  updateCelebrationCouple,
  updateCelebrationStory,
  addTimelineItem,
  updateTimelineItem,
  deleteTimelineItem,
  addEventItem,
  updateEventItem,
  deleteEventItem,
  addGuestItem,
  updateGuestItem,
  deleteGuestItem,
  deleteLiveEventItem,
  addTodoItem,
  updateTodoItem,
  deleteTodoItem,
  setCelebrationCostAnalysis,
  type CostAnalysisItem,
  type TodoItem,
  type Celebration,
  type CelebrationInfoInput,
  type CelebrationStoryInput,
  type TimelineItem,
  type EventItem,
  type GuestItem,
  type InviteChannel,
  type GuestTableAssignment,
  type SeatingLayoutElement,
  updateEventSeatingLayout,
  updateGuestTableAssignments,
  isCelebrationLocked,
  isLiveEventConfirmationRequired,
  liveEventStatus,
  setLiveEventItemStatus,
  CHILD_GENDERS,
  type ChildGender,
  type LocalizedText,
} from "@/lib/celebrations";
import {
  saveTimelineImage,
  deleteTimelineImage,
  saveCelebrationHeroBackground,
  saveCelebrationInvitation,
  deleteLiveEventImage,
  assertStorageQuota,
  heroBackgroundUpload,
  invitationUpload,
} from "@/lib/uploads";
import { storageQuotaErrorMessage } from "@/lib/storageQuotaMessage";
import { logAction } from "@/lib/logActions";
import { samePhone } from "@/lib/invitationMessage";
import { newCheckinKey, setCheckinKey } from "@/lib/checkin";
import {
  recordInviteSent,
  regenerateInviteToken,
  setInvitationMessage,
} from "@/lib/guestInvites";
import { getCurrentUser, getCurrentUserId } from "@/lib/auth";
import type { User } from "@/lib/users";
import {
  createSpouseUserIfMissing,
  readSpouse,
  readSpousePassword,
  validateSpouseLogins,
} from "../spouses";
import { LOCALES, localizedLabel } from "./localizedText";
import { optimizeImageFile } from "@/lib/images";
import { parseHexColor } from "@/lib/theme";
import { listServices } from "@/lib/services";
import {
  createCoupleCost,
  deleteCoupleCost,
  getCoupleCost,
  updateCoupleCost,
  type CoupleCost,
  type CoupleCostInput,
} from "@/lib/coupleCosts";
import type { AppLocale } from "@/i18n/routing";

export interface CelebrationInfoFormState {
  error?: string;
}

// Shared by every tab's save action in this route — role check +
// professionalId ownership, same shape as assertAccess() in the list's
// actions.ts but returning a translated error string directly instead of
// relying on notFound() (Server Actions can't use that, see access.ts).
async function assertTabAccess(celebration: Celebration): Promise<{ error: string } | { user: User }> {
  const t = await getTranslations("celebrations.errors");
  const user = await getCurrentUser();
  if (!user || !canAccessCelebration(user, celebration)) {
    return { error: t("forbidden") };
  }
  // Archived (or being archived): read-only for everyone, Root included.
  if (isCelebrationLocked(celebration)) {
    return { error: t("archived") };
  }
  return { user };
}

function parseOptionalNumber(value: FormDataEntryValue | null): number | undefined {
  const s = String(value ?? "").trim();
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function parseOptionalDate(value: FormDataEntryValue | null): Date | undefined {
  const s = String(value ?? "").trim();
  if (!s) return undefined;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Web-size version (lib/images.ts) — before the quota check and the S3 write.
async function getHeroBackgroundFile(formData: FormData): Promise<File | null> {
  const file = formData.get("heroBackground");
  return file instanceof File && file.size > 0 ? optimizeImageFile(file, "heroBackground") : null;
}

// Web-size version (lib/images.ts) — before the quota check and the S3 write.
async function getInvitationFile(formData: FormData): Promise<File | null> {
  const file = formData.get("invitation");
  return file instanceof File && file.size > 0 ? optimizeImageFile(file, "invitation") : null;
}

// Reads `${name}.el` / `${name}.en` / `${name}.ru` (see LocalizedField.tsx,
// which renders one input per locale under those names) into a LocalizedText,
// dropping empty languages. Returns undefined if none were filled in at all.
function readLocalizedText(formData: FormData, name: string): LocalizedText | undefined {
  const value: LocalizedText = {};
  for (const lang of LOCALES) {
    const v = String(formData.get(`${name}.${lang}`) ?? "").trim();
    if (v) value[lang] = v;
  }
  return Object.keys(value).length ? value : undefined;
}

// `el` is always active (see DEFAULT_ACTIVE_LANGUAGES in lib/celebrations.ts
// — required fields fall back to it) and isn't its own checkbox in the form;
// `en`/`ru` come from checked `<input name="activeLanguages" value="en"|"ru">`
// checkboxes (see CelebrationInfoForm.tsx).
function readChildGender(formData: FormData): ChildGender | undefined {
  const value = String(formData.get("childGender") ?? "");
  return CHILD_GENDERS.includes(value as ChildGender) ? (value as ChildGender) : undefined;
}

function readActiveLanguages(formData: FormData): AppLocale[] {
  const extra = formData
    .getAll("activeLanguages")
    .map(String)
    .filter((v): v is AppLocale => v === "en" || v === "ru");
  return ["el", ...extra];
}

function toLoggable(input: CelebrationInfoInput) {
  return {
    ...input,
    celebrationDate: input.celebrationDate?.toISOString(),
  };
}

export async function updateCelebrationInfoAction(
  id: string,
  _prevState: CelebrationInfoFormState,
  formData: FormData
): Promise<CelebrationInfoFormState> {
  const t = await getTranslations("celebrations.errors");
  const tInfo = await getTranslations("celebrations.info.errors");

  const before = await getCelebrationById(id);
  if (!before) return { error: t("notFound") };

  const access = await assertTabAccess(before);
  if ("error" in access) return { error: access.error };

  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: tInfo("required") };

  const input: CelebrationInfoInput = {
    title,
    celebrationDate: parseOptionalDate(formData.get("celebrationDate")),
    headline: readLocalizedText(formData, "headline"),
    quote: readLocalizedText(formData, "quote"),
    countdownParagraph: readLocalizedText(formData, "countdownParagraph"),
    godparentInfo: before.type === "Christening" ? readLocalizedText(formData, "godparentInfo") : undefined,
    activeLanguages: readActiveLanguages(formData),
    maxGuestsPerInvitation: parseOptionalNumber(formData.get("maxGuestsPerInvitation")),
    showMaxGuests: formData.get("showMaxGuests") === "on",
    showSeating: formData.get("showSeating") === "on",
    showLive: formData.get("showLive") === "on",
    showReservation: formData.get("showReservation") === "on",
    isSitePublic: formData.get("isSitePublic") === "on",
    isConfirmationRequiredOnLiveEvents: formData.get("isConfirmationRequiredOnLiveEvents") === "on",
    // Only a Christening has a child; anything else clears it.
    childGender: before.type === "Christening" ? readChildGender(formData) : undefined,
    childName:
      before.type === "Christening" ? String(formData.get("childName") ?? "").trim().slice(0, 80) || undefined : undefined,
    // Empty / invalid = use the type/gender default (lib/theme.ts).
    themeColor: parseHexColor(formData.get("themeColor")),
    heroDateColor: parseHexColor(formData.get("heroDateColor")),
    heroInfoColor: parseHexColor(formData.get("heroInfoColor")),
  };

  // Both images are checked against the celebration's own cap and the
  // owning professional's storage quota together, before anything is
  // written, so a rejected upload never leaves the form half-saved.
  const heroBackground = await getHeroBackgroundFile(formData);
  const invitation = await getInvitationFile(formData);
  try {
    await assertStorageQuota(
      before.professionalId,
      [
        ...(heroBackground ? [heroBackgroundUpload(before.professionalId, id, heroBackground)] : []),
        ...(invitation ? [invitationUpload(before.professionalId, id, invitation)] : []),
      ],
      id
    );
  } catch (err) {
    const message = await storageQuotaErrorMessage(err);
    if (!message) throw err;
    return { error: message };
  }

  // A reserved subdomain follows the date; a clash rejects the change.
  const actorId = (await getCurrentUserId()) ?? "system";
  const follow = await followCelebrationChange(
    id,
    title,
    { type: before.type, celebrationDate: input.celebrationDate },
    actorId
  );
  if (!follow.ok) return { error: t("subdomainClash", { label: follow.label }) };

  try {
    await updateCelebrationInfo(id, input);
  } catch {
    await followCelebrationChange(id, title, before, actorId); // move it back
    return { error: t("updateFailed") };
  }

  let heroBackgroundFilename = before.heroBackgroundFilename;
  if (heroBackground) {
    heroBackgroundFilename = await saveCelebrationHeroBackground(
      before.professionalId,
      id,
      heroBackground
    );
    await setCelebrationHeroBackground(id, heroBackgroundFilename);
  }

  let invitationFilename = before.invitationFilename;
  if (invitation) {
    invitationFilename = await saveCelebrationInvitation(before.professionalId, id, invitation);
    await setCelebrationInvitation(id, invitationFilename);
  }

  await logAction({
    userId: actorId,
    type: "info",
    category: "Celebrations",
    message: `Updated celebration info "${title}"`,
    dataFrom: toLoggable({
      title: before.title,
      celebrationDate: before.celebrationDate,
      headline: before.headline,
      quote: before.quote,
      countdownParagraph: before.countdownParagraph,
      godparentInfo: before.godparentInfo,
      activeLanguages: before.activeLanguages ?? ["el"],
      maxGuestsPerInvitation: before.maxGuestsPerInvitation,
      showMaxGuests: before.showMaxGuests ?? false,
      showSeating: before.showSeating ?? false,
      showLive: before.showLive ?? false,
      showReservation: before.showReservation ?? false,
      isSitePublic: before.isSitePublic ?? false,
      isConfirmationRequiredOnLiveEvents: isLiveEventConfirmationRequired(before),
      childGender: before.childGender,
      childName: before.childName,
      themeColor: before.themeColor,
      heroDateColor: before.heroDateColor,
      heroInfoColor: before.heroInfoColor,
    }),
    dataTo: toLoggable(input),
  });

  revalidatePath(`/celebrations/${id}`);
  return redirect({ href: `/celebrations/${id}`, locale: await getLocale() });
}

export interface CelebrationCoupleFormState {
  error?: string;
}

export async function updateCelebrationCoupleAction(
  id: string,
  _prevState: CelebrationCoupleFormState,
  formData: FormData
): Promise<CelebrationCoupleFormState> {
  const t = await getTranslations("celebrations.errors");
  const tCouple = await getTranslations("celebrations.coupleInfo.errors");

  const before = await getCelebrationById(id);
  if (!before) return { error: t("notFound") };

  const access = await assertTabAccess(before);
  if ("error" in access) return { error: access.error };

  const husband = readSpouse(formData, "husband");
  if ("error" in husband) return { error: tCouple("required") };

  const wife = readSpouse(formData, "wife");
  if ("error" in wife) return { error: tCouple("required") };

  const logins = [
    { spouse: husband, password: readSpousePassword(formData, "husband") },
    { spouse: wife, password: readSpousePassword(formData, "wife") },
  ];
  const loginError = await validateSpouseLogins(logins);
  if (loginError) return { error: loginError };

  try {
    await updateCelebrationCouple(id, { husband, wife });
  } catch {
    return { error: t("updateFailed") };
  }

  const actorId = (await getCurrentUserId()) ?? "system";

  await logAction({
    userId: actorId,
    type: "info",
    category: "Celebrations",
    message: `Updated couple info for "${before.title}"`,
    dataFrom: { husband: before.husband, wife: before.wife },
    dataTo: { husband, wife },
  });

  for (const login of logins) {
    await createSpouseUserIfMissing(id, login, actorId);
  }

  revalidatePath(`/celebrations/${id}/couple-info`);
  return redirect({ href: `/celebrations/${id}/couple-info`, locale: await getLocale() });
}

export interface CelebrationStoryFormState {
  error?: string;
}

export async function updateCelebrationStoryAction(
  id: string,
  _prevState: CelebrationStoryFormState,
  formData: FormData
): Promise<CelebrationStoryFormState> {
  const t = await getTranslations("celebrations.errors");

  const before = await getCelebrationById(id);
  if (!before) return { error: t("notFound") };

  const access = await assertTabAccess(before);
  if ("error" in access) return { error: access.error };

  const input: CelebrationStoryInput = {
    storyTitle: readLocalizedText(formData, "storyTitle"),
    storySubtitle: readLocalizedText(formData, "storySubtitle"),
    storyParagraph: readLocalizedText(formData, "storyParagraph"),
  };

  try {
    await updateCelebrationStory(id, input);
  } catch {
    return { error: t("updateFailed") };
  }

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated story info for "${before.title}"`,
    dataFrom: {
      storyTitle: before.storyTitle,
      storySubtitle: before.storySubtitle,
      storyParagraph: before.storyParagraph,
    },
    dataTo: input,
  });

  revalidatePath(`/celebrations/${id}/story`);
  return redirect({ href: `/celebrations/${id}/story`, locale: await getLocale() });
}

export interface TimelineItemFormState {
  error?: string;
}

// Web-size version (lib/images.ts) — before the quota check and the S3 write.
async function getTimelineImageFile(formData: FormData): Promise<File | null> {
  const file = formData.get("image");
  return file instanceof File && file.size > 0 ? optimizeImageFile(file, "timeline") : null;
}

function readTimelineItemForm(
  formData: FormData
): { error: string } | { title: LocalizedText; description?: LocalizedText; date?: Date } {
  const title = readLocalizedText(formData, "title");
  if (!title?.el) return { error: "required" };

  const description = readLocalizedText(formData, "description");
  const date = parseOptionalDate(formData.get("date"));

  return { title, ...(description ? { description } : {}), ...(date ? { date } : {}) };
}

export async function createTimelineItemAction(
  celebrationId: string,
  _prevState: TimelineItemFormState,
  formData: FormData
): Promise<TimelineItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tStory = await getTranslations("celebrations.story.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const parsed = readTimelineItemForm(formData);
  if ("error" in parsed) return { error: tStory("titleRequired") };

  const image = await getTimelineImageFile(formData);
  let imageFilename: string | undefined;
  if (image) {
    try {
      imageFilename = await saveTimelineImage(celebration.professionalId, celebrationId, image);
    } catch (err) {
      const message = await storageQuotaErrorMessage(err);
      if (!message) throw err;
      return { error: message };
    }
  }

  const newItem = await addTimelineItem(celebrationId, {
    title: parsed.title,
    ...(parsed.description ? { description: parsed.description } : {}),
    ...(parsed.date ? { date: parsed.date } : {}),
    ...(imageFilename ? { imageFilename } : {}),
  });

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "success",
    category: "Celebrations",
    message: `Added timeline item "${localizedLabel(newItem.title)}" to "${celebration.title}"`,
    dataTo: newItem,
  });

  revalidatePath(`/celebrations/${celebrationId}/story`);
  return redirect({ href: `/celebrations/${celebrationId}/story`, locale: await getLocale() });
}

export async function updateTimelineItemAction(
  celebrationId: string,
  itemId: string,
  _prevState: TimelineItemFormState,
  formData: FormData
): Promise<TimelineItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tStory = await getTranslations("celebrations.story.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const existing = celebration.timeline?.find((item) => item.id === itemId);
  if (!existing) return { error: t("notFound") };

  const parsed = readTimelineItemForm(formData);
  if ("error" in parsed) return { error: tStory("titleRequired") };

  const image = await getTimelineImageFile(formData);
  let imageFilename = existing.imageFilename;
  if (image) {
    // New image first (its quota check credits back the one it replaces),
    // old one deleted only once that succeeded — a rejected upload keeps the
    // item's current image.
    try {
      imageFilename = await saveTimelineImage(
        celebration.professionalId,
        celebrationId,
        image,
        existing.imageFilename
      );
    } catch (err) {
      const message = await storageQuotaErrorMessage(err);
      if (!message) throw err;
      return { error: message };
    }
    if (existing.imageFilename) {
      await deleteTimelineImage(celebration.professionalId, celebrationId, existing.imageFilename);
    }
  }

  const updated: Omit<TimelineItem, "id"> = {
    title: parsed.title,
    ...(parsed.description ? { description: parsed.description } : {}),
    ...(parsed.date ? { date: parsed.date } : {}),
    ...(imageFilename ? { imageFilename } : {}),
  };

  await updateTimelineItem(celebrationId, itemId, updated);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated timeline item "${localizedLabel(parsed.title)}" on "${celebration.title}"`,
    dataFrom: existing,
    dataTo: { id: itemId, ...updated },
  });

  revalidatePath(`/celebrations/${celebrationId}/story`);
  return redirect({ href: `/celebrations/${celebrationId}/story`, locale: await getLocale() });
}

export async function deleteTimelineItemAction(celebrationId: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.timeline?.find((item) => item.id === itemId);
  if (!existing) return;

  if (existing.imageFilename) {
    await deleteTimelineImage(celebration.professionalId, celebrationId, existing.imageFilename);
  }

  await deleteTimelineItem(celebrationId, itemId);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Celebrations",
    message: `Deleted timeline item "${localizedLabel(existing.title)}" from "${celebration.title}"`,
    dataFrom: existing,
  });

  revalidatePath(`/celebrations/${celebrationId}/story`);
}

export interface EventItemFormState {
  error?: string;
}

function readEventItemForm(
  formData: FormData
):
  | { error: string }
  | Omit<EventItem, "id"> {
  const title = readLocalizedText(formData, "title");
  if (!title?.el) return { error: "required" };

  const description = readLocalizedText(formData, "description");
  const area = String(formData.get("area") ?? "").trim() || undefined;
  const date = parseOptionalDate(formData.get("date"));
  const city = String(formData.get("city") ?? "").trim() || undefined;
  const address = String(formData.get("address") ?? "").trim() || undefined;
  const postCode = String(formData.get("postCode") ?? "").trim() || undefined;
  const country = String(formData.get("country") ?? "").trim() || undefined;
  const mapLat = parseOptionalNumber(formData.get("mapLat"));
  const mapLng = parseOptionalNumber(formData.get("mapLng"));
  const hasSeating = formData.get("hasSeating") === "on";

  return {
    title,
    hasSeating,
    ...(description ? { description } : {}),
    ...(area ? { area } : {}),
    ...(date ? { date } : {}),
    ...(city ? { city } : {}),
    ...(address ? { address } : {}),
    ...(postCode ? { postCode } : {}),
    ...(country ? { country } : {}),
    ...(mapLat !== undefined ? { mapLat } : {}),
    ...(mapLng !== undefined ? { mapLng } : {}),
  };
}

export async function createEventItemAction(
  celebrationId: string,
  _prevState: EventItemFormState,
  formData: FormData
): Promise<EventItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tEvents = await getTranslations("celebrations.events.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const parsed = readEventItemForm(formData);
  if ("error" in parsed) return { error: tEvents("titleRequired") };

  const newItem = await addEventItem(celebrationId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "success",
    category: "Celebrations",
    message: `Added event "${localizedLabel(newItem.title)}" to "${celebration.title}"`,
    dataTo: newItem,
  });

  revalidatePath(`/celebrations/${celebrationId}/events`);
  return redirect({ href: `/celebrations/${celebrationId}/events`, locale: await getLocale() });
}

export async function updateEventItemAction(
  celebrationId: string,
  itemId: string,
  _prevState: EventItemFormState,
  formData: FormData
): Promise<EventItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tEvents = await getTranslations("celebrations.events.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const existing = celebration.events?.find((item) => item.id === itemId);
  if (!existing) return { error: t("notFound") };

  const parsed = readEventItemForm(formData);
  if ("error" in parsed) return { error: tEvents("titleRequired") };

  await updateEventItem(celebrationId, itemId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated event "${localizedLabel(parsed.title)}" on "${celebration.title}"`,
    dataFrom: existing,
    dataTo: { id: itemId, ...parsed },
  });

  revalidatePath(`/celebrations/${celebrationId}/events`);
  return redirect({ href: `/celebrations/${celebrationId}/events`, locale: await getLocale() });
}

export async function deleteEventItemAction(celebrationId: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.events?.find((item) => item.id === itemId);
  if (!existing) return;

  await deleteEventItem(celebrationId, itemId);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Celebrations",
    message: `Deleted event "${localizedLabel(existing.title)}" from "${celebration.title}"`,
    dataFrom: existing,
  });

  revalidatePath(`/celebrations/${celebrationId}/events`);
}

export interface TodoItemFormState {
  error?: string;
  // Set on a successful save — the form closes its dialog (no redirect: the
  // list is shown both on the Todo tab and the standalone /todos/[id] page).
  done?: boolean;
}

// The todo list renders on two routes; refresh both after any change.
function revalidateTodos(celebrationId: string): void {
  revalidatePath(`/celebrations/${celebrationId}/todos`);
  revalidatePath(`/todos/${celebrationId}`);
}

// `<input type="datetime-local">` sends "YYYY-MM-DDTHH:mm" with no zone.
// Stored as that wall-clock time in UTC (and shown back with timeZone UTC),
// the same no-zone-shift convention the app's plain date fields use.
function parseOptionalDateTime(value: FormDataEntryValue | null): Date | undefined {
  const s = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return undefined;
  const d = new Date(`${s}Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// `completed` is a checkbox: ticking it stamps completedAt now, but re-saving
// an already-completed todo keeps its original completion time.
// `price` (EUR) is optional; "12,50" and "12.50" both work, rounded to cents.
// Errors are keys under celebrations.todos.errors.
function readTodoItemForm(
  formData: FormData,
  existing?: TodoItem
): { error: "titleRequired" | "priceInvalid" } | Omit<TodoItem, "id"> {
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: "titleRequired" };

  const rawPrice = String(formData.get("price") ?? "").trim().replace(",", ".");
  let price: number | undefined;
  if (rawPrice) {
    const value = Number(rawPrice);
    if (!Number.isFinite(value) || value < 0 || value > 10_000_000) return { error: "priceInvalid" };
    price = Math.round(value * 100) / 100;
  }

  const description = String(formData.get("description") ?? "").trim() || undefined;
  const scheduleAt = parseOptionalDateTime(formData.get("scheduleAt"));
  const completedAt =
    formData.get("completed") === "on" ? (existing?.completedAt ?? new Date()) : undefined;

  // Reminders (worker: TodoRemindersJob). What was already sent is kept only
  // while the date stays the same and reminders stay on — a new date or
  // turning them back on sends them again.
  const remind = formData.get("remind") === "on";
  const sameDate = (existing?.scheduleAt?.getTime() ?? null) === (scheduleAt?.getTime() ?? null);
  const remindersSent = remind && existing?.remind && sameDate ? existing.remindersSent : undefined;

  return {
    title,
    ...(description ? { description } : {}),
    ...(scheduleAt ? { scheduleAt } : {}),
    ...(price !== undefined ? { price } : {}),
    ...(remind ? { remind } : {}),
    ...(remindersSent ? { remindersSent } : {}),
    ...(completedAt ? { completedAt } : {}),
  };
}

export async function createTodoItemAction(
  celebrationId: string,
  _prevState: TodoItemFormState,
  formData: FormData
): Promise<TodoItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tTodos = await getTranslations("celebrations.todos.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const parsed = readTodoItemForm(formData);
  if ("error" in parsed) return { error: tTodos(parsed.error) };

  const newItem = await addTodoItem(celebrationId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "success",
    category: "Celebrations",
    message: `Added todo "${newItem.title}" to "${celebration.title}"`,
    dataTo: newItem,
  });

  revalidateTodos(celebrationId);
  return { done: true };
}

export async function updateTodoItemAction(
  celebrationId: string,
  itemId: string,
  _prevState: TodoItemFormState,
  formData: FormData
): Promise<TodoItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tTodos = await getTranslations("celebrations.todos.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const existing = celebration.todos?.find((item) => item.id === itemId);
  if (!existing) return { error: t("notFound") };

  const parsed = readTodoItemForm(formData, existing);
  if ("error" in parsed) return { error: tTodos(parsed.error) };

  await updateTodoItem(celebrationId, itemId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated todo "${parsed.title}" on "${celebration.title}"`,
    dataFrom: existing,
    dataTo: { id: itemId, ...parsed },
  });

  revalidateTodos(celebrationId);
  return { done: true };
}

// The table's quick checkbox: completes (stamping now) or reopens one todo.
export async function setTodoCompletedAction(
  celebrationId: string,
  itemId: string,
  completed: boolean
): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.todos?.find((item) => item.id === itemId);
  if (!existing) return;

  // Everything but completedAt is kept as it is (incl. the price).
  const next: Omit<TodoItem, "id"> = { ...existing };
  delete (next as Partial<TodoItem>).id;
  if (completed) next.completedAt = existing.completedAt ?? new Date();
  else delete next.completedAt;
  await updateTodoItem(celebrationId, itemId, next);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `${completed ? "Completed" : "Reopened"} todo "${existing.title}" on "${celebration.title}"`,
    dataFrom: existing,
    dataTo: { id: itemId, ...next },
  });

  revalidateTodos(celebrationId);
}

export async function deleteTodoItemAction(celebrationId: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.todos?.find((item) => item.id === itemId);
  if (!existing) return;

  await deleteTodoItem(celebrationId, itemId);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Celebrations",
    message: `Deleted todo "${existing.title}" from "${celebration.title}"`,
    dataFrom: existing,
  });

  revalidateTodos(celebrationId);
}

export interface GuestItemFormState {
  error?: string;
}

function readGuestItemForm(
  formData: FormData
):
  | { error: string }
  | Omit<GuestItem, "id"> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "required" };

  const phone = String(formData.get("phone") ?? "").trim() || undefined;
  const email = String(formData.get("email") ?? "").trim() || undefined;
  const expectedAttendees = parseOptionalNumber(formData.get("expectedAttendees"));
  const confirmedAttendees = parseOptionalNumber(formData.get("confirmedAttendees"));
  const confirmationDate = parseOptionalDate(formData.get("confirmationDate"));
  const localeRaw = String(formData.get("locale") ?? "");
  const locale = (LOCALES as readonly string[]).includes(localeRaw) ? (localeRaw as AppLocale) : undefined;

  return {
    name,
    ...(locale ? { locale } : {}),
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    ...(expectedAttendees !== undefined ? { expectedAttendees } : {}),
    ...(confirmedAttendees !== undefined ? { confirmedAttendees } : {}),
    ...(confirmationDate ? { confirmationDate } : {}),
  };
}

// Email/phone only need to be unique among this celebration's own guests,
// not globally — two different celebrations can happily invite the same
// person. `excludeId` skips the guest being edited so saving it unchanged
// doesn't flag itself as a duplicate of itself.
function findDuplicateGuestContact(
  guests: GuestItem[],
  input: { email?: string; phone?: string },
  excludeId?: string
): "email" | "phone" | null {
  for (const guest of guests) {
    if (guest.id === excludeId) continue;
    if (input.email && guest.email?.toLowerCase() === input.email.toLowerCase()) {
      return "email";
    }
    if (input.phone && samePhone(guest.phone, input.phone)) {
      return "phone";
    }
  }
  return null;
}

export async function createGuestItemAction(
  celebrationId: string,
  _prevState: GuestItemFormState,
  formData: FormData
): Promise<GuestItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tGuests = await getTranslations("celebrations.guests.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const parsed = readGuestItemForm(formData);
  if ("error" in parsed) return { error: tGuests("nameRequired") };

  const duplicate = findDuplicateGuestContact(celebration.guests ?? [], parsed);
  if (duplicate === "email") return { error: tGuests("emailTaken") };
  if (duplicate === "phone") return { error: tGuests("phoneTaken") };

  const newItem = await addGuestItem(celebrationId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "success",
    category: "Celebrations",
    message: `Added guest "${newItem.name}" to "${celebration.title}"`,
    dataTo: newItem,
  });

  revalidatePath(`/celebrations/${celebrationId}/guests`);
  return redirect({ href: `/celebrations/${celebrationId}/guests`, locale: await getLocale() });
}

export async function updateGuestItemAction(
  celebrationId: string,
  itemId: string,
  _prevState: GuestItemFormState,
  formData: FormData
): Promise<GuestItemFormState> {
  const t = await getTranslations("celebrations.errors");
  const tGuests = await getTranslations("celebrations.guests.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };

  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const existing = celebration.guests?.find((item) => item.id === itemId);
  if (!existing) return { error: t("notFound") };

  const parsed = readGuestItemForm(formData);
  if ("error" in parsed) return { error: tGuests("nameRequired") };

  const duplicate = findDuplicateGuestContact(celebration.guests ?? [], parsed, itemId);
  if (duplicate === "email") return { error: tGuests("emailTaken") };
  if (duplicate === "phone") return { error: tGuests("phoneTaken") };

  // The form has no deniedDate field (only the public RSVP sets it) — keep a
  // guest's "declined" status unless this edit marks them confirmed.
  await updateGuestItem(celebrationId, itemId, {
    ...parsed,
    ...(existing.deniedDate && !parsed.confirmationDate ? { deniedDate: existing.deniedDate } : {}),
  });

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated guest "${parsed.name}" on "${celebration.title}"`,
    dataFrom: existing,
    dataTo: { id: itemId, ...parsed },
  });

  revalidatePath(`/celebrations/${celebrationId}/guests`);
  return redirect({ href: `/celebrations/${celebrationId}/guests`, locale: await getLocale() });
}

export async function deleteGuestItemAction(celebrationId: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.guests?.find((item) => item.id === itemId);
  if (!existing) return;

  await deleteGuestItem(celebrationId, itemId);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Celebrations",
    message: `Deleted guest "${existing.name}" from "${celebration.title}"`,
    dataFrom: existing,
  });

  revalidatePath(`/celebrations/${celebrationId}/guests`);
}

// Delete-only — see LiveEventItem in lib/celebrations.ts: no admin create/
// edit action, records are seeded (or, in future, added by a public/guest
// endpoint) and only removable from this tab.
export async function deleteLiveEventItemAction(celebrationId: string, itemId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.liveEvents?.find((item) => item.id === itemId);
  if (!existing) return;

  await deleteLiveEventImage(celebration.professionalId, celebrationId, existing.imageFilename);
  await deleteLiveEventItem(celebrationId, itemId);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Celebrations",
    message: `Deleted live event photo "${existing.title}" from "${celebration.title}"`,
    dataFrom: existing,
  });

  revalidatePath(`/celebrations/${celebrationId}/live-events`);
}

// Live photo moderation: publish (also restores a denied one) or deny.
export async function moderateLiveEventItemAction(
  celebrationId: string,
  itemId: string,
  status: "published" | "denied"
): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;

  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const existing = celebration.liveEvents?.find((item) => item.id === itemId);
  if (!existing || liveEventStatus(existing) === status) return;

  await setLiveEventItemStatus(celebrationId, itemId, status);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: status === "published" ? "success" : "warning",
    category: "Celebrations",
    message: `${status === "published" ? "Published" : "Denied"} live event photo "${existing.title}" on "${celebration.title}"`,
    dataFrom: { id: itemId, status: liveEventStatus(existing) },
    dataTo: { id: itemId, status },
  });

  revalidatePath(`/celebrations/${celebrationId}/live-events`);
}

// ---------------------------------------------------------------------------
// Domain tab — subdomain reservations (docs/CELEBRATION-SUBDOMAINS.md)
// ---------------------------------------------------------------------------

export type SubdomainAvailability =
  | { status: "available" }
  | { status: "taken" }
  | { status: "current" }
  | { status: "invalid"; reason: LabelError }
  | { status: "error" };

// Live check while typing. Same access rules as reserving, minus premium
// (harmless read; the reserve action enforces premium).
export async function checkSubdomainAvailabilityAction(
  id: string,
  rawLabel: string
): Promise<SubdomainAvailability> {
  const celebration = await getCelebrationById(id);
  if (!celebration?.celebrationDate) return { status: "error" };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { status: "error" };

  const label = normalizeLabel(rawLabel);
  const invalid = validateLabel(label);
  if (invalid) return { status: "invalid", reason: invalid };

  const domain = domainForType(celebration.type);
  const current = await getCelebrationSubdomain(id);
  if (current?.domain === domain && current.label === label) return { status: "current" };

  const free = await isSubdomainAvailable(
    domain,
    label,
    reservationPeriod(celebration.celebrationDate),
    id
  );
  return { status: free ? "available" : "taken" };
}

export interface SubdomainFormState {
  error?: string;
}

export async function reserveSubdomainAction(
  id: string,
  _prevState: SubdomainFormState,
  formData: FormData
): Promise<SubdomainFormState> {
  const t = await getTranslations("celebrations.domain.errors");
  const celebration = await getCelebrationById(id);
  if (!celebration) return { error: t("notFound") };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  if (!(await canReserveSubdomain(celebration))) return { error: t("premiumRequired") };
  if (!celebration.celebrationDate) return { error: t("dateRequired") };

  const label = normalizeLabel(String(formData.get("label") ?? ""));
  const invalid = validateLabel(label);
  if (invalid) return { error: t(`invalid.${invalid}`) };

  const actorId = (await getCurrentUserId()) ?? "system";
  const before = await getCelebrationSubdomain(id);
  const result = await reserveSubdomain(celebration, label, actorId);
  if (!result.ok) return { error: t("taken") };

  if (!before || before.label !== label || before.domain !== result.subdomain.domain) {
    await logAction({
      userId: actorId,
      type: "success",
      category: "Celebrations",
      message: before
        ? `Changed subdomain of "${celebration.title}" to ${label}.${result.subdomain.domain}`
        : `Reserved subdomain ${label}.${result.subdomain.domain} for "${celebration.title}"`,
      ...(before ? { dataFrom: before } : {}),
      dataTo: result.subdomain,
    });
  }

  revalidatePath(`/celebrations/${id}/domain`);
  return redirect({ href: `/celebrations/${id}/domain`, locale: await getLocale() });
}

// Release is allowed even after a Premium → Free downgrade (decision: keep
// existing reservations, but the owner may still give theirs up).
export async function releaseSubdomainAction(id: string): Promise<void> {
  const celebration = await getCelebrationById(id);
  if (!celebration) return;
  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  const released = await releaseSubdomain(id);
  if (released) {
    await logAction({
      userId: (await getCurrentUserId()) ?? "system",
      type: "warning",
      category: "Celebrations",
      message: `Released subdomain ${released.label}.${released.domain} of "${celebration.title}"`,
      dataFrom: released,
    });
  }
  revalidatePath(`/celebrations/${id}/domain`);
}

// ---------------------------------------------------------------------------
// Guest invitations (Guests tab) — CLAUDE.md "Guest invitations"
// ---------------------------------------------------------------------------

const INVITE_CHANNELS: InviteChannel[] = ["whatsapp", "viber", "share"];

// Called when the sender clicks WhatsApp / Viber / Share for a guest. The
// apps don't report whether the message was actually sent, so "invited"
// means "the sender opened the message for this guest".
export async function recordGuestInvitedAction(
  celebrationId: string,
  guestId: string,
  via: InviteChannel
): Promise<{ ok: boolean }> {
  if (!INVITE_CHANNELS.includes(via)) return { ok: false };
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { ok: false };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { ok: false };
  const guest = celebration.guests?.find((g) => g.id === guestId);
  if (!guest) return { ok: false };

  await recordInviteSent(celebrationId, guestId, via);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Guests",
    message: `Sent the invitation to "${guest.name}" (${celebration.title}) via ${via}`,
    dataTo: { guestId, via },
  });
  revalidatePath(`/celebrations/${celebrationId}/guests`);
  return { ok: true };
}

// New personal link for a guest; the previous one stops working.
export async function regenerateGuestInviteAction(celebrationId: string, guestId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;
  const access = await assertTabAccess(celebration);
  if ("error" in access) return;
  const guest = celebration.guests?.find((g) => g.id === guestId);
  if (!guest) return;

  await regenerateInviteToken(celebrationId, guestId);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Guests",
    message: `Issued a new personal invitation link for "${guest.name}" (${celebration.title}); the old one no longer works`,
    dataTo: { guestId },
  });
  revalidatePath(`/celebrations/${celebrationId}/guests`);
}

export interface InvitationMessageFormState {
  error?: string;
}

export async function updateInvitationMessageAction(
  celebrationId: string,
  _prevState: InvitationMessageFormState,
  formData: FormData
): Promise<InvitationMessageFormState> {
  const t = await getTranslations("celebrations.errors");
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };

  const message = readLocalizedText(formData, "invitationMessage");
  await setInvitationMessage(celebrationId, message);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Guests",
    message: `Updated the invitation message of "${celebration.title}"`,
    dataFrom: celebration.invitationMessage,
    dataTo: message,
  });

  revalidatePath(`/celebrations/${celebrationId}/guests`);
  return redirect({ href: `/celebrations/${celebrationId}/guests`, locale: await getLocale() });
}

// ---------------------------------------------------------------------------
// Seating — layout designer (events/[eventId]/seating-layout) and table
// assignment (Guests tab). Ported from the recovered 2026-08-26 work.
// ---------------------------------------------------------------------------

const SEATING_TYPES = new Set(["table-circle", "table-rect", "placeholder"]);
const MAX_LAYOUT_ELEMENTS = 300;
const MAX_COORD = 20000;

// The editor sends a plain array (not FormData); never trust its shape.
function sanitizeLayout(input: unknown): SeatingLayoutElement[] | null {
  if (!Array.isArray(input) || input.length > MAX_LAYOUT_ELEMENTS) return null;
  const num = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
  const out: SeatingLayoutElement[] = [];
  const ids = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const el = raw as Record<string, unknown>;
    const id = typeof el.id === "string" ? el.id.slice(0, 64) : "";
    const type = typeof el.type === "string" && SEATING_TYPES.has(el.type) ? (el.type as SeatingLayoutElement["type"]) : null;
    const x = num(el.x, -MAX_COORD, MAX_COORD), y = num(el.y, -MAX_COORD, MAX_COORD);
    const width = num(el.width, 1, MAX_COORD), height = num(el.height, 1, MAX_COORD);
    if (!id || ids.has(id) || !type || x === null || y === null || width === null || height === null) return null;
    ids.add(id);
    const item: SeatingLayoutElement = { id, type, x, y, width, height };
    if (type === "placeholder") {
      if (typeof el.label === "string" && el.label.trim()) item.label = el.label.trim().slice(0, 60);
    } else {
      if (typeof el.code === "string" && el.code.trim()) item.code = el.code.trim().slice(0, 20);
      const maxPeople = num(el.maxPeople, 0, 1000);
      if (maxPeople !== null) item.maxPeople = Math.round(maxPeople);
    }
    out.push(item);
  }
  return out;
}

export interface SeatingLayoutFormState {
  error?: string;
}

// Called directly from EventSeatingLayoutEditor's Save button with the
// elements array built on the canvas.
export async function updateEventSeatingLayoutAction(
  celebrationId: string,
  eventId: string,
  elements: SeatingLayoutElement[]
): Promise<SeatingLayoutFormState> {
  const t = await getTranslations("celebrations.errors");
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };
  const existing = celebration.events?.find((item) => item.id === eventId);
  if (!existing?.hasSeating) return { error: t("notFound") };

  const clean = sanitizeLayout(elements);
  if (!clean) return { error: t("updateFailed") };

  await updateEventSeatingLayout(celebrationId, eventId, clean);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Events",
    message: `Updated seating layout for event "${localizedLabel(existing.title)}" on "${celebration.title}"`,
    dataFrom: { elementCount: existing.seatingLayout?.length ?? 0 },
    dataTo: { elementCount: clean.length },
  });
  revalidatePath(`/celebrations/${celebrationId}/events/${eventId}/seating-layout`);
  return {};
}

export interface GuestTableAssignmentFormState {
  error?: string;
}

// The "Assign table" dialog: one `table.<eventId>` select per seating event.
// Only real tables (not placeholders) still on the event's layout are kept,
// and a guest who declined can't hold a table.
export async function updateGuestTableAssignmentsAction(
  celebrationId: string,
  guestId: string,
  _prevState: GuestTableAssignmentFormState,
  formData: FormData
): Promise<GuestTableAssignmentFormState> {
  const t = await getTranslations("celebrations.errors");
  const tGuests = await getTranslations("celebrations.guests.errors");
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };
  const existing = celebration.guests?.find((item) => item.id === guestId);
  if (!existing) return { error: t("notFound") };
  if (existing.deniedDate) return { error: tGuests("denied") };

  const assignments: GuestTableAssignment[] = [];
  for (const event of (celebration.events ?? []).filter((e) => e.hasSeating)) {
    const tableId = String(formData.get(`table.${event.id}`) ?? "").trim();
    if (!tableId) continue;
    const isTable = event.seatingLayout?.some(
      (el) => el.id === tableId && (el.type === "table-circle" || el.type === "table-rect")
    );
    if (isTable) assignments.push({ eventId: event.id, tableId });
  }

  await updateGuestTableAssignments(celebrationId, guestId, assignments);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Guests",
    message: `Updated table assignments for guest "${existing.name}" on "${celebration.title}"`,
    dataFrom: { tableAssignments: existing.tableAssignments ?? [] },
    dataTo: { tableAssignments: assignments },
  });
  revalidatePath(`/celebrations/${celebrationId}/guests`);
  return redirect({ href: `/celebrations/${celebrationId}/guests`, locale: await getLocale() });
}

// ---------------------------------------------------------------------------
// Door check-in — staff link (Events tab). CLAUDE.md "Check-in".
// ---------------------------------------------------------------------------

// Creates (or replaces) the secret check-in key; any previous staff link
// stops working.
export async function createCheckinKeyAction(celebrationId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;
  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  await setCheckinKey(celebrationId, newCheckinKey());
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Security",
    message: celebration.checkinKey
      ? `Replaced the staff check-in link of "${celebration.title}" (the old one no longer works)`
      : `Created a staff check-in link for "${celebration.title}"`,
  });
  revalidatePath(`/celebrations/${celebrationId}/events`);
}

export async function revokeCheckinKeyAction(celebrationId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration?.checkinKey) return;
  const access = await assertTabAccess(celebration);
  if ("error" in access) return;

  await setCheckinKey(celebrationId, null);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Security",
    message: `Removed the staff check-in link of "${celebration.title}"`,
  });
  revalidatePath(`/celebrations/${celebrationId}/events`);
}

// ---------------------------------------------------------------------------
// Cost analysis (Root / owning Professional only)
// ---------------------------------------------------------------------------

export interface CostAnalysisFormState {
  error?: string;
  saved?: boolean;
}

// `items` is JSON [{serviceId, price}] — the services picked for this
// celebration and the price agreed with the customer for each. Titles and list
// prices are never taken from the client: they're copied from the owning
// professional's service (or kept from the saved copy if it was deleted since),
// and only those services are accepted. An empty price falls back to the list
// price. Saved as one $set of the whole selection.
export async function saveCostAnalysisAction(
  celebrationId: string,
  _prevState: CostAnalysisFormState,
  formData: FormData
): Promise<CostAnalysisFormState> {
  const t = await getTranslations("celebrations.errors");
  const tCost = await getTranslations("celebrations.costAnalysis.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };
  const access = await assertTabAccess(celebration);
  if ("error" in access) return { error: access.error };
  if (access.user.role === "Couple") return { error: t("forbidden") };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: tCost("invalid") };
  }
  if (!Array.isArray(raw) || raw.length > 500) return { error: tCost("invalid") };

  const services = new Map(
    (await listServices(celebration.professionalId)).map((s) => [s._id.toString(), s])
  );
  const before = celebration.costAnalysis ?? [];
  const savedCopies = new Map(before.map((item) => [item.serviceId, item]));

  const items: CostAnalysisItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const serviceId = typeof entry?.serviceId === "string" ? entry.serviceId : "";
    if (!serviceId || seen.has(serviceId)) continue;
    const service = services.get(serviceId);
    const copy = savedCopies.get(serviceId);
    if (!service && !copy) continue; // not this professional's service
    seen.add(serviceId);

    const title = service?.title ?? copy!.title;
    const listPrice = service ? service.price : copy!.listPrice;
    const rawPrice = String(entry?.price ?? "").trim().replace(",", ".");
    let price: number;
    if (rawPrice) {
      const value = Number(rawPrice);
      if (!Number.isFinite(value) || value < 0 || value > 10_000_000) {
        return { error: tCost("priceInvalid", { service: title }) };
      }
      price = Math.round(value * 100) / 100;
    } else if (listPrice !== undefined) {
      price = listPrice;
    } else {
      return { error: tCost("priceRequired", { service: title }) };
    }

    items.push({ serviceId, title, ...(listPrice !== undefined ? { listPrice } : {}), price });
  }

  await setCelebrationCostAnalysis(celebrationId, items);

  const total = (list: CostAnalysisItem[]) => list.reduce((sum, item) => sum + item.price, 0);
  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated the cost analysis of "${celebration.title}" (${items.length} service(s), total ${total(items).toFixed(2)} EUR)`,
    dataFrom: { costAnalysis: before, total: total(before) },
    dataTo: { costAnalysis: items, total: total(items) },
  });

  revalidatePath(`/celebrations/${celebrationId}/cost-analysis`);
  revalidatePath("/");
  return { saved: true };
}

// ---------------------------------------------------------------------------
// Couple cost analysis (lib/coupleCosts.ts, own collection) — the couple's
// own expenses. Kept apart from the professional's cost analysis above: only
// the Couple (and Root) may use it, a Professional is refused.

export interface CoupleCostFormState {
  error?: string;
  done?: boolean;
}

// Couple + Root only, on top of assertTabAccess() (ownership + archive lock).
async function assertCoupleCostAccess(
  celebration: Celebration
): Promise<{ error: string } | { user: User }> {
  const access = await assertTabAccess(celebration);
  if ("error" in access) return access;
  if (access.user.role === "Professional") {
    const t = await getTranslations("celebrations.errors");
    return { error: t("forbidden") };
  }
  return access;
}

// Title and cost required; "12,50" and "12.50" both work, rounded to cents.
// The due date comes from <input type="date"> ("YYYY-MM-DD") and is stored as
// UTC midnight. Errors are keys under celebrations.coupleCostAnalysis.errors.
// Reminders (worker: TodoRemindersJob) need a due date. What was already sent
// is kept only while the due date stays the same and reminders stay on — a
// new date or turning them back on sends them again.
function readCoupleCostForm(
  formData: FormData,
  existing?: CoupleCost
): { error: "titleRequired" | "costRequired" | "costInvalid" | "dueDateInvalid" | "remindNeedsDueDate" } | CoupleCostInput {
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  if (!title) return { error: "titleRequired" };

  const rawCost = String(formData.get("cost") ?? "").trim().replace(",", ".");
  if (!rawCost) return { error: "costRequired" };
  const value = Number(rawCost);
  if (!Number.isFinite(value) || value < 0 || value > 10_000_000) return { error: "costInvalid" };
  const cost = Math.round(value * 100) / 100;

  const rawDue = String(formData.get("dueDate") ?? "").trim();
  let dueDate: Date | undefined;
  if (rawDue) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDue)) return { error: "dueDateInvalid" };
    dueDate = new Date(`${rawDue}T00:00:00Z`);
    if (Number.isNaN(dueDate.getTime())) return { error: "dueDateInvalid" };
  }

  const description = String(formData.get("description") ?? "").trim().slice(0, 5000) || undefined;

  const remind = formData.get("remind") === "on";
  if (remind && !dueDate) return { error: "remindNeedsDueDate" };
  const sameDate = (existing?.dueDate?.getTime() ?? null) === (dueDate?.getTime() ?? null);
  const remindersSent = remind && existing?.remind && sameDate ? existing.remindersSent : undefined;

  return {
    title,
    cost,
    remind,
    ...(description ? { description } : {}),
    ...(dueDate ? { dueDate } : {}),
    ...(remindersSent ? { remindersSent } : {}),
  };
}

function revalidateCoupleCosts(celebrationId: string): void {
  revalidatePath(`/celebrations/${celebrationId}/couple-cost-analysis`);
}

export async function createCoupleCostAction(
  celebrationId: string,
  _prevState: CoupleCostFormState,
  formData: FormData
): Promise<CoupleCostFormState> {
  const t = await getTranslations("celebrations.errors");
  const tCost = await getTranslations("celebrations.coupleCostAnalysis.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };
  const access = await assertCoupleCostAccess(celebration);
  if ("error" in access) return { error: access.error };

  const parsed = readCoupleCostForm(formData);
  if ("error" in parsed) return { error: tCost(parsed.error) };

  const created = await createCoupleCost(celebrationId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "success",
    category: "Celebrations",
    message: `Added couple cost "${created.title}" (${created.cost.toFixed(2)} EUR) to "${celebration.title}"`,
    dataTo: created,
  });

  revalidateCoupleCosts(celebrationId);
  return { done: true };
}

export async function updateCoupleCostAction(
  celebrationId: string,
  costId: string,
  _prevState: CoupleCostFormState,
  formData: FormData
): Promise<CoupleCostFormState> {
  const t = await getTranslations("celebrations.errors");
  const tCost = await getTranslations("celebrations.coupleCostAnalysis.errors");

  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return { error: t("notFound") };
  const access = await assertCoupleCostAccess(celebration);
  if ("error" in access) return { error: access.error };

  const existing = await getCoupleCost(celebrationId, costId);
  if (!existing) return { error: t("notFound") };

  const parsed = readCoupleCostForm(formData, existing);
  if ("error" in parsed) return { error: tCost(parsed.error) };

  await updateCoupleCost(celebrationId, costId, parsed);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Celebrations",
    message: `Updated couple cost "${parsed.title}" on "${celebration.title}"`,
    dataFrom: existing,
    dataTo: { _id: costId, ...parsed },
  });

  revalidateCoupleCosts(celebrationId);
  return { done: true };
}

export async function deleteCoupleCostAction(celebrationId: string, costId: string): Promise<void> {
  const celebration = await getCelebrationById(celebrationId);
  if (!celebration) return;
  const access = await assertCoupleCostAccess(celebration);
  if ("error" in access) return;

  const existing = await getCoupleCost(celebrationId, costId);
  if (!existing) return;

  await deleteCoupleCost(celebrationId, costId);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Celebrations",
    message: `Deleted couple cost "${existing.title}" from "${celebration.title}"`,
    dataFrom: existing,
  });

  revalidateCoupleCosts(celebrationId);
}

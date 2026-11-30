import { randomUUID } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import type { Celebration, CelebrationType, LiveEventItem } from "../celebrations";
import type { Professional } from "../professionals";
import { SEED_ASSETS } from "../seed/assets";
import { saveLiveEventImageFromPath } from "../uploads";
import type { Migration } from "./index";

// Demo data for the features recovered on 2026-11-29 (live photo moderation,
// Christening themes, dashboard charts), so they can be seen in production
// under the seeded "Test Company" professional. Everything is matched by
// natural keys and skipped when missing or already there: nothing existing is
// ever changed except setting a Christening's unset childGender.

const PROFESSIONAL = "Test Company";

// Moderation: guest photos in each state on the showcase wedding.
const MODERATION_CELEBRATION = "Dimitris & Maria Marriage";
const DEMO_PHOTOS: {
  title: string;
  description: string;
  status: "pending" | "denied";
  eventIndex: number;
  guestIndex: number;
  minutesAfterLatest: number;
  source: string;
}[] = [
  {
    title: "Cutting the Cake",
    description: "Three tiers and not a crumb left by midnight.",
    status: "pending",
    eventIndex: 2,
    guestIndex: 0,
    minutesAfterLatest: 35,
    source: SEED_ASSETS.story2,
  },
  {
    title: "Sparklers Exit",
    description: "Everyone lined up outside for the send-off.",
    status: "pending",
    eventIndex: 2,
    guestIndex: 1,
    minutesAfterLatest: 95,
    source: SEED_ASSETS.story3,
  },
  {
    title: "Blurry Selfie",
    description: "Not our best angle.",
    status: "denied",
    eventIndex: 1,
    guestIndex: 1,
    minutesAfterLatest: 10,
    source: SEED_ASSETS.story1,
  },
];

// Dashboard: small celebrations spread over two years, with prices. No spouse
// emails, so no Couple logins are created; not public.
const DEMO_CELEBRATIONS: {
  title: string;
  type: CelebrationType;
  husband: [string, string];
  wife: [string, string];
  date: Date;
  price: number;
}[] = [
  { title: "Demo – Wedding of Anna & Petros", type: "Marriage", husband: ["Petros", "Georgiou"], wife: ["Anna", "Papadaki"], date: new Date(Date.UTC(2026, 4, 16)), price: 3200 },
  { title: "Demo – Wedding of Eleni & Kostas", type: "Marriage", husband: ["Kostas", "Nikolaou"], wife: ["Eleni", "Dimou"], date: new Date(Date.UTC(2026, 5, 27)), price: 4100 },
  { title: "Demo – Christening of Sofia", type: "Christening", husband: ["Andreas", "Vlachos"], wife: ["Maria", "Vlachou"], date: new Date(Date.UTC(2026, 6, 12)), price: 1400 },
  { title: "Demo – Wedding of Ioanna & Nikos", type: "Marriage", husband: ["Nikos", "Antoniou"], wife: ["Ioanna", "Kyriakou"], date: new Date(Date.UTC(2026, 8, 5)), price: 3600 },
  { title: "Demo – Christening of Lefteris", type: "Christening", husband: ["Michalis", "Stavrou"], wife: ["Despina", "Stavrou"], date: new Date(Date.UTC(2026, 9, 18)), price: 1250 },
  { title: "Demo – Wedding of Christina & Alexis", type: "Marriage", husband: ["Alexis", "Pappas"], wife: ["Christina", "Mavridou"], date: new Date(Date.UTC(2027, 6, 3)), price: 4500 },
];

export const demoNewFeatures: Migration = {
  id: "20261129-02-demo-new-features",
  description: "Demo data for live photo moderation, Christening themes and the dashboard charts (Test Company)",
  async up(db: Db) {
    const professional = await db
      .collection<Professional>("Professionals")
      .findOne({ companyName: PROFESSIONAL });
    if (!professional) return `skipped — no "${PROFESSIONAL}" professional`;
    const professionalId = professional._id.toString();
    const celebrations = db.collection<Celebration>("Celebrations");
    const done: string[] = [];

    // 1. Christening theme: the boy palette on the seeded christening.
    const themed = await celebrations.updateOne(
      { title: "Christening of Alexandros", professionalId, type: "Christening", childGender: { $exists: false } },
      { $set: { childGender: "Boy" } }
    );
    if (themed.modifiedCount) done.push("childGender Boy on Christening of Alexandros");

    // 2. Moderation: pending + denied guest photos.
    const wedding = await celebrations.findOne({ title: MODERATION_CELEBRATION, professionalId });
    const event = (i: number) => wedding?.events?.[i] ?? wedding?.events?.[0];
    const guest = (i: number) => wedding?.guests?.[i] ?? wedding?.guests?.[0];
    if (wedding && event(0) && guest(0)) {
      const id = wedding._id.toString();
      // Times after the wedding's latest existing photo (event dates carry no
      // time of day), so the demo photos read as later in the night.
      const latest = Math.max(
        0,
        ...(wedding.liveEvents ?? []).map((item) => item.uploadedAt.getTime())
      );
      const base = latest || (wedding.celebrationDate ?? new Date()).getTime();
      let added = 0;
      for (const photo of DEMO_PHOTOS) {
        if (wedding.liveEvents?.some((item) => item.title === photo.title)) continue;
        const ev = event(photo.eventIndex)!;
        const imageFilename = await saveLiveEventImageFromPath(professionalId, id, photo.source);
        const item: LiveEventItem = {
          id: new ObjectId().toString(),
          eventId: ev.id,
          imageFilename,
          uploadedByGuestId: guest(photo.guestIndex)!.id,
          uploadedAt: new Date(base + photo.minutesAfterLatest * 60_000),
          title: photo.title,
          description: photo.description,
          status: photo.status,
        };
        // Atomic $push, like a real guest upload.
        await celebrations.updateOne({ _id: wedding._id }, { $push: { liveEvents: item } });
        added++;
      }
      if (added) done.push(`${added} moderation demo photo(s) on "${MODERATION_CELEBRATION}"`);
    }

    // 3. Dashboard: demo celebrations with dates and prices.
    let created = 0;
    for (const demo of DEMO_CELEBRATIONS) {
      if (await celebrations.findOne({ title: demo.title, professionalId })) continue;
      await celebrations.insertOne({
        _id: new ObjectId(),
        guid: randomUUID(),
        title: demo.title,
        type: demo.type,
        professionalId,
        husband: { firstName: demo.husband[0], lastName: demo.husband[1] },
        wife: { firstName: demo.wife[0], lastName: demo.wife[1] },
        celebrationDate: demo.date,
        // (price: demo.price was here — Celebration.price is gone; income now
        // comes from the cost analysis. Applied migration, kept otherwise as is.)
        activeLanguages: ["el"],
        isSitePublic: false,
        createdAt: new Date(),
      });
      created++;
    }
    if (created) done.push(`${created} demo celebration(s) for the dashboard`);

    return done.length ? done.join("; ") : "skipped — demo data already there";
  },
};

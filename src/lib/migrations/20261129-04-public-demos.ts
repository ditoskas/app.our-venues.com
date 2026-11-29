import type { Db } from "mongodb";
import type { Celebration } from "../celebrations";
import type { Professional } from "../professionals";
import type { Migration } from "./index";

// Makes the "Test Company" demo celebrations public (isSitePublic: guests open
// the site without email/phone verification), so the demos — the themed
// christenings, the dashboard "Demo – …" ones — can be viewed directly. Runs
// once; "Dimitris & Maria Marriage" (the seeded private-site example, with the
// access page) and "Nikos & Eleni Wedding" are left as they are.
export const publicDemos: Migration = {
  id: "20261129-04-public-demos",
  description: "Make the Test Company demo celebrations public",
  async up(db: Db) {
    const professional = await db
      .collection<Professional>("Professionals")
      .findOne({ companyName: "Test Company" });
    if (!professional) return 'skipped — no "Test Company" professional';

    const res = await db.collection<Celebration>("Celebrations").updateMany(
      {
        professionalId: professional._id.toString(),
        $or: [{ title: /^Demo – / }, { title: "Christening of Alexandros" }],
        isSitePublic: { $ne: true },
      },
      { $set: { isSitePublic: true } }
    );
    return res.modifiedCount ? `made ${res.modifiedCount} demo celebration(s) public` : "skipped — already public";
  },
};

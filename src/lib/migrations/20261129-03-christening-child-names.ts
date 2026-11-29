import type { Db } from "mongodb";
import type { Celebration, ChildGender } from "../celebrations";
import type { Professional } from "../professionals";
import type { Migration } from "./index";

// The child's name (and gender, for the palette) on the demo christenings of
// "Test Company", so their sites show the baby instead of the parents
// (CLAUDE.md "Christening themes"). Matched by title; a name or gender that's
// already set is never changed.
const CHILDREN: Record<string, { name: string; gender: ChildGender }> = {
  "Christening of Alexandros": { name: "Alexandros", gender: "Boy" },
  "Demo – Christening of Sofia": { name: "Sofia", gender: "Girl" },
  "Demo – Christening of Lefteris": { name: "Lefteris", gender: "Boy" },
};

export const christeningChildNames: Migration = {
  id: "20261129-03-christening-child-names",
  description: "Child's name and gender on the demo christenings (Test Company)",
  async up(db: Db) {
    const professional = await db
      .collection<Professional>("Professionals")
      .findOne({ companyName: "Test Company" });
    if (!professional) return 'skipped — no "Test Company" professional';
    const professionalId = professional._id.toString();
    const col = db.collection<Celebration>("Celebrations");

    const done: string[] = [];
    for (const [title, child] of Object.entries(CHILDREN)) {
      const filter = { title, professionalId, type: "Christening" as const };
      const named = await col.updateOne({ ...filter, childName: { $exists: false } }, { $set: { childName: child.name } });
      const gendered = await col.updateOne(
        { ...filter, childGender: { $exists: false } },
        { $set: { childGender: child.gender } }
      );
      if (named.modifiedCount || gendered.modifiedCount) done.push(title);
    }
    return done.length ? `set the child on ${done.join(", ")}` : "skipped — nothing to set";
  },
};

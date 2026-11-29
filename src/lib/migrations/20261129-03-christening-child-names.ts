import type { Db } from "mongodb";
import type { Celebration, ChildGender, LocalizedText } from "../celebrations";
import type { Professional } from "../professionals";
import type { Migration } from "./index";

// The child's name, gender (for the palette) and godparent text on the demo
// christenings of "Test Company", so their sites show the baby instead of the
// parents (CLAUDE.md "Christening themes"). Matched by title; a value that's
// already set is never changed.
const godparent = (el: string, en: string): LocalizedText => ({ el, en });
const CHILDREN: Record<string, { name: string; gender: ChildGender; godparent: LocalizedText }> = {
  "Christening of Alexandros": {
    name: "Alexandros",
    gender: "Boy",
    godparent: godparent(
      "Νονός: Νίκος Παπαδόπουλος\nΚουμπάρος των γονιών από τα φοιτητικά τους χρόνια.",
      "Godfather: Nikos Papadopoulos\nThe parents' best man since their student days."
    ),
  },
  "Demo – Christening of Sofia": {
    name: "Sofia",
    gender: "Girl",
    godparent: godparent("Νονά: Ελένη Κωνσταντίνου", "Godmother: Eleni Konstantinou"),
  },
  "Demo – Christening of Lefteris": {
    name: "Lefteris",
    gender: "Boy",
    godparent: godparent("Νονός: Γιάννης Δούκας\nΘείος του μικρού Λευτέρη.", "Godfather: Giannis Doukas\nLittle Lefteris' uncle."),
  },
};

export const christeningChildNames: Migration = {
  id: "20261129-03-christening-child-names",
  description: "Child's name, gender and godparent on the demo christenings (Test Company)",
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
      const godparented = await col.updateOne(
        { ...filter, godparentInfo: { $exists: false } },
        { $set: { godparentInfo: child.godparent } }
      );
      if (named.modifiedCount || gendered.modifiedCount || godparented.modifiedCount) done.push(title);
    }
    return done.length ? `set the child on ${done.join(", ")}` : "skipped — nothing to set";
  },
};

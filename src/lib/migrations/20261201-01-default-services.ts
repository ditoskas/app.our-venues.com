import type { Db } from "mongodb";
import type { Professional } from "../professionals";
import { ensureDefaultServices } from "../services";
import type { Migration } from "./index";

// The default price list (docs/professional-services.md) for every
// professional that existed before the Services page — new ones get it when
// they're created. ensureDefaultServices() skips anyone who already has
// services, so this is safe to run next to live use.
export const defaultServices: Migration = {
  id: "20261201-01-default-services",
  description: "Default services (docs/professional-services.md) for existing professionals",
  async up(db: Db) {
    const professionals = await db.collection<Professional>("Professionals").find({}).toArray();
    const done: string[] = [];
    for (const p of professionals) {
      const added = await ensureDefaultServices(p._id.toString());
      if (added) done.push(`${p.companyName} (${added})`);
    }
    return done.length ? `added default services for ${done.join(", ")}` : "skipped — everyone already has services";
  },
};

import type { Db } from "mongodb";
import type { Migration } from "./index";

// Prices (EUR) for the seeded demo celebrations, so the dashboard's income
// chart has something to show (CLAUDE.md "Dashboard charts"). Matched by
// title; a celebration that already has a price is never changed.
const DEMO_PRICES: Record<string, number> = {
  "Dimitris & Maria Marriage": 4500,
  "Nikos & Eleni Wedding": 3800,
  "Christening of Alexandros": 1600,
};

export const demoPrices: Migration = {
  id: "20261129-01-demo-prices",
  description: "Set prices on the demo celebrations that have none",
  async up(db: Db) {
    // Untyped: Celebration.price no longer exists (income = cost analysis);
    // kept as applied, it only matters on a fresh database.
    const col = db.collection("Celebrations");
    const updated: string[] = [];
    for (const [title, price] of Object.entries(DEMO_PRICES)) {
      const res = await col.updateOne({ title, price: { $exists: false } }, { $set: { price } });
      if (res.modifiedCount) updated.push(title);
    }
    return updated.length ? `set prices on ${updated.join(", ")}` : "skipped — no demo celebration without a price";
  },
};

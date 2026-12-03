import { Collection, ObjectId } from "mongodb";
import { getDb } from "./mongodb";

// The Couple's own cost analysis: free-form expenses they track per
// celebration (dress, rings, honeymoon…), with full CRUD from the
// celebration's "Couple cost analysis" tab. Deliberately its own collection
// and never mixed with the professional's cost analysis
// (Celebration.costAnalysis + Services, see lib/services.ts) — it isn't picked
// from a price list, isn't shown to the Professional and doesn't feed the
// dashboard's income.

export const COUPLE_COSTS_COLLECTION = "CoupleCosts";

export interface CoupleCost {
  _id: ObjectId;
  celebrationId: string;
  title: string;
  description?: string; // unset when empty
  notes?: string; // free-text notes, unset when empty
  cost: number; // EUR, rounded to cents
  // A calendar date, stored as UTC midnight (the app's no-zone-shift
  // convention for plain date fields); unset when empty.
  dueDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CoupleCostInput {
  title: string;
  description?: string;
  notes?: string;
  cost: number;
  dueDate?: Date;
}

async function coupleCostsCollection(): Promise<Collection<CoupleCost>> {
  const db = await getDb();
  return db.collection<CoupleCost>(COUPLE_COSTS_COLLECTION);
}

export async function ensureCoupleCostIndexes(): Promise<void> {
  const col = await coupleCostsCollection();
  await col.createIndex({ celebrationId: 1, createdAt: 1 });
}

// Ordering for display is done client-side (sortable columns).
export async function listCoupleCosts(celebrationId: string): Promise<CoupleCost[]> {
  const col = await coupleCostsCollection();
  return col.find({ celebrationId }).sort({ createdAt: 1 }).toArray();
}

// Scoped to the celebration, so an id from another celebration never matches.
export async function getCoupleCost(celebrationId: string, id: string): Promise<CoupleCost | null> {
  if (!ObjectId.isValid(id)) return null;
  const col = await coupleCostsCollection();
  return col.findOne({ _id: new ObjectId(id), celebrationId });
}

export async function createCoupleCost(celebrationId: string, input: CoupleCostInput): Promise<CoupleCost> {
  const now = new Date();
  const doc: Omit<CoupleCost, "_id"> = {
    celebrationId,
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    cost: input.cost,
    ...(input.dueDate ? { dueDate: input.dueDate } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const col = await coupleCostsCollection();
  const result = await col.insertOne(doc as CoupleCost);
  return { ...doc, _id: result.insertedId } as CoupleCost;
}

// An empty description/notes/due date removes it ($unset) rather than storing null.
export async function updateCoupleCost(celebrationId: string, id: string, input: CoupleCostInput): Promise<void> {
  const col = await coupleCostsCollection();
  const unset = {
    ...(!input.description ? { description: "" as const } : {}),
    ...(!input.notes ? { notes: "" as const } : {}),
    ...(!input.dueDate ? { dueDate: "" as const } : {}),
  };
  await col.updateOne(
    { _id: new ObjectId(id), celebrationId },
    {
      $set: {
        title: input.title,
        cost: input.cost,
        updatedAt: new Date(),
        ...(input.description ? { description: input.description } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
        ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    }
  );
}

export async function deleteCoupleCost(celebrationId: string, id: string): Promise<void> {
  const col = await coupleCostsCollection();
  await col.deleteOne({ _id: new ObjectId(id), celebrationId });
}

// Called when the celebration itself is deleted.
export async function deleteCoupleCostsForCelebration(celebrationId: string): Promise<void> {
  const col = await coupleCostsCollection();
  await col.deleteMany({ celebrationId });
}

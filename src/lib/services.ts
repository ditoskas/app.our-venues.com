import { Collection, ObjectId } from "mongodb";
import { getDb } from "./mongodb";
import type { CelebrationType } from "./celebrations";
import { readDocList } from "./docLists";
import type { ServiceAppliesTo } from "./serviceAppliesTo";

// A professional's own price list ("Services" page, Professionals only):
// what they offer, their usual price, and whether it applies to marriages,
// christenings or both. A celebration's Cost analysis tab picks from it and
// records the price actually agreed (Celebration.costAnalysis).

export const SERVICES_COLLECTION = "Services";

export { SERVICE_APPLIES_TO, type ServiceAppliesTo } from "./serviceAppliesTo";

export interface Service {
  _id: ObjectId;
  professionalId: string;
  title: string;
  price?: number; // EUR, the usual price; unset until the professional fills it
  appliesTo: ServiceAppliesTo;
  notes?: string; // free-text, internal; unset when empty
  createdAt: Date;
  updatedAt: Date;
}

export interface ServiceInput {
  title: string;
  price?: number;
  appliesTo: ServiceAppliesTo;
  notes?: string;
}

// docs/professional-services.md — one title per line (lib/docLists.ts).
export const DEFAULT_SERVICES_FILE = "professional-services.md";

async function servicesCollection(): Promise<Collection<Service>> {
  const db = await getDb();
  return db.collection<Service>(SERVICES_COLLECTION);
}

export async function ensureServiceIndexes(): Promise<void> {
  const col = await servicesCollection();
  await col.createIndex({ professionalId: 1, title: 1 });
}

export function serviceAppliesTo(service: Pick<Service, "appliesTo">, type: CelebrationType): boolean {
  return service.appliesTo === "Both" || service.appliesTo === type;
}

export async function listServices(professionalId: string): Promise<Service[]> {
  const col = await servicesCollection();
  return col
    .find({ professionalId })
    .collation({ locale: "el", strength: 1 })
    .sort({ title: 1 })
    .toArray();
}

export async function getServiceById(id: string): Promise<Service | null> {
  if (!ObjectId.isValid(id)) return null;
  const col = await servicesCollection();
  return col.findOne({ _id: new ObjectId(id) });
}

export async function createService(professionalId: string, input: ServiceInput): Promise<Service> {
  const now = new Date();
  const doc: Omit<Service, "_id"> = {
    professionalId,
    title: input.title,
    ...(input.price !== undefined ? { price: input.price } : {}),
    appliesTo: input.appliesTo,
    ...(input.notes ? { notes: input.notes } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const col = await servicesCollection();
  const result = await col.insertOne(doc as Service);
  return { ...doc, _id: result.insertedId } as Service;
}

// An empty price/notes removes it ($unset) rather than storing null.
export async function updateService(id: string, input: ServiceInput): Promise<void> {
  const col = await servicesCollection();
  await col.updateOne(
    { _id: new ObjectId(id) },
    {
      $set: {
        title: input.title,
        appliesTo: input.appliesTo,
        updatedAt: new Date(),
        ...(input.price !== undefined ? { price: input.price } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
      },
      ...(input.price === undefined || !input.notes
        ? {
            $unset: {
              ...(input.price === undefined ? { price: "" as const } : {}),
              ...(!input.notes ? { notes: "" as const } : {}),
            },
          }
        : {}),
    }
  );
}

export async function deleteService(id: string): Promise<void> {
  const col = await servicesCollection();
  await col.deleteOne({ _id: new ObjectId(id) });
}

export async function deleteServicesForProfessional(professionalId: string): Promise<void> {
  const col = await servicesCollection();
  await col.deleteMany({ professionalId });
}

// Gives a professional the default list (docs/professional-services.md) —
// only if they have no services at all, so it never duplicates or brings
// back ones they deleted. Defaults apply to both types, with no price: the
// professional fills those in. Returns how many were added.
export async function ensureDefaultServices(professionalId: string): Promise<number> {
  const col = await servicesCollection();
  if (await col.countDocuments({ professionalId }, { limit: 1 })) return 0;
  const titles = readDocList(DEFAULT_SERVICES_FILE);
  if (titles.length === 0) return 0;
  const now = new Date();
  await col.insertMany(
    titles.map((title) => ({
      professionalId,
      title,
      appliesTo: "Both" as const,
      createdAt: now,
      updatedAt: now,
    })) as Service[]
  );
  return titles.length;
}

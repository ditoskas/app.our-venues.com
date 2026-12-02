import { requirePageRole } from "@/lib/auth";
import { listServices } from "@/lib/services";
import ServicesManager, { type SerializedService } from "./ServicesManager";

export const dynamic = "force-dynamic";

// Professionals only: their own price list (lib/services.ts). Root opens a
// professional's list with "Act as" (it has no professional of its own).
export default async function ServicesPage() {
  const user = await requirePageRole(["Professional"]);
  const services = user.professionalId ? await listServices(user.professionalId) : [];

  const serialized: SerializedService[] = services.map((s) => ({
    _id: s._id.toString(),
    title: s.title,
    price: s.price,
    appliesTo: s.appliesTo,
    notes: s.notes,
  }));

  return <ServicesManager services={serialized} />;
}

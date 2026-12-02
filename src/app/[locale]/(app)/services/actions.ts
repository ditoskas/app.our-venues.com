"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import {
  SERVICE_APPLIES_TO,
  createService,
  deleteService,
  getServiceById,
  updateService,
  type Service,
  type ServiceAppliesTo,
  type ServiceInput,
} from "@/lib/services";
import { logAction } from "@/lib/logActions";
import { getCurrentUser, getCurrentUserId } from "@/lib/auth";

export interface ServiceFormState {
  error?: string;
}

// Professionals only, and only their own services. The professionalId always
// comes from the session, never from the form.
async function currentProfessionalId(): Promise<string | null> {
  const user = await getCurrentUser();
  return user?.role === "Professional" && user.professionalId ? user.professionalId : null;
}

async function ownService(id: string, professionalId: string): Promise<Service | null> {
  const service = await getServiceById(id);
  return service && service.professionalId === professionalId ? service : null;
}

// Errors are keys under services.errors. Price: optional, EUR, "12,50" or
// "12.50", rounded to cents.
function readServiceForm(formData: FormData): { error: "titleRequired" | "priceInvalid" } | ServiceInput {
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  if (!title) return { error: "titleRequired" };

  const rawPrice = String(formData.get("price") ?? "").trim().replace(",", ".");
  let price: number | undefined;
  if (rawPrice) {
    const value = Number(rawPrice);
    if (!Number.isFinite(value) || value < 0 || value > 10_000_000) return { error: "priceInvalid" };
    price = Math.round(value * 100) / 100;
  }

  const raw = String(formData.get("appliesTo") ?? "");
  const appliesTo: ServiceAppliesTo = (SERVICE_APPLIES_TO as readonly string[]).includes(raw)
    ? (raw as ServiceAppliesTo)
    : "Both";

  const notes = String(formData.get("notes") ?? "").trim().slice(0, 5000);

  return { title, appliesTo, ...(price !== undefined ? { price } : {}), ...(notes ? { notes } : {}) };
}

function toLoggable(s: Service) {
  return { title: s.title, price: s.price, appliesTo: s.appliesTo, notes: s.notes };
}

export async function createServiceAction(
  _prevState: ServiceFormState,
  formData: FormData
): Promise<ServiceFormState> {
  const t = await getTranslations("services.errors");
  const professionalId = await currentProfessionalId();
  if (!professionalId) return { error: t("forbidden") };

  const parsed = readServiceForm(formData);
  if ("error" in parsed) return { error: t(parsed.error) };

  let service: Service;
  try {
    service = await createService(professionalId, parsed);
  } catch {
    return { error: t("saveFailed") };
  }

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "success",
    category: "Services",
    message: `Created service "${service.title}"`,
    dataTo: toLoggable(service),
  });

  revalidatePath("/services");
  return redirect({ href: "/services", locale: await getLocale() });
}

export async function updateServiceAction(
  id: string,
  _prevState: ServiceFormState,
  formData: FormData
): Promise<ServiceFormState> {
  const t = await getTranslations("services.errors");
  const professionalId = await currentProfessionalId();
  if (!professionalId) return { error: t("forbidden") };

  const before = await ownService(id, professionalId);
  if (!before) return { error: t("notFound") };

  const parsed = readServiceForm(formData);
  if ("error" in parsed) return { error: t(parsed.error) };

  try {
    await updateService(id, parsed);
  } catch {
    return { error: t("saveFailed") };
  }

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "info",
    category: "Services",
    message: `Updated service "${before.title}"`,
    dataFrom: toLoggable(before),
    dataTo: parsed,
  });

  revalidatePath("/services");
  return redirect({ href: "/services", locale: await getLocale() });
}

// Celebrations that already picked this service keep their own copy of it
// (Celebration.costAnalysis), so deleting it here doesn't change them.
export async function deleteServiceAction(id: string): Promise<void> {
  const professionalId = await currentProfessionalId();
  if (!professionalId) return;

  const service = await ownService(id, professionalId);
  if (!service) return;

  await deleteService(id);

  await logAction({
    userId: (await getCurrentUserId()) ?? "system",
    type: "warning",
    category: "Services",
    message: `Deleted service "${service.title}"`,
    dataFrom: toLoggable(service),
  });

  revalidatePath("/services");
}

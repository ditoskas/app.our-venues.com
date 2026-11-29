import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ListTodo, ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { requireCelebrationAccess } from "@/app/[locale]/(app)/celebrations/[id]/access";
import TodosManager from "@/app/[locale]/(app)/celebrations/[id]/TodosManager";
import { serializeTodos } from "@/app/[locale]/(app)/celebrations/[id]/todoItems";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("celebrations.todos.standalone");
  return { title: t("title") };
}

// Standalone, phone-friendly todo list for one celebration — like the door
// check-in page, but it lives in this app and uses the normal admin login
// (proxy.ts redirects to /login and back) instead of a key. Deliberately
// outside the (app) route group: no navbar, no celebration tabs.
export default async function StandaloneTodosPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { celebration } = await requireCelebrationAccess(id);
  const t = await getTranslations("celebrations.todos.standalone");

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-5 px-4 py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-serif text-2xl text-foreground">
            <ListTodo className="h-6 w-6 text-accent-dark" /> {t("title")}
          </h1>
          <p className="text-sm text-muted">{celebration.title}</p>
        </div>
        <Link
          href={`/celebrations/${id}/todos`}
          className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent-dark"
        >
          <ArrowLeft size={14} />
          {t("openAdmin")}
        </Link>
      </header>

      <TodosManager celebrationId={id} items={serializeTodos(celebration)} />
    </div>
  );
}

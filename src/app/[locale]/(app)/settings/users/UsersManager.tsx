"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import FormDialog from "@/components/FormDialog";
import MobileCards from "@/components/MobileCards";
import UserForm from "./UserForm";
import DeleteUserButton from "./DeleteUserButton";
import { createUserAction, updateUserAction, deleteUserAction } from "./actions";
import type { Role } from "@/lib/users";
import type { AppLocale } from "@/i18n/routing";
import type { CelebrationOption } from "@/lib/userScope";

export interface SerializedUser {
  _id: string;
  displayName: string;
  username: string;
  role: Role;
  professionalId?: string;
  coupleId?: string;
  defaultLocale: AppLocale;
}

type DialogState = { mode: "create" } | { mode: "edit"; user: SerializedUser } | null;

export default function UsersManager({
  users,
  celebrationOptions,
  manageableIds,
}: {
  users: SerializedUser[];
  // Set for the Professional-scoped /users page; omitted for Root's
  // /settings/users (every row manageable, raw-id form fields).
  celebrationOptions?: CelebrationOption[];
  manageableIds?: string[];
}) {
  const canManage = (id: string) => !manageableIds || manageableIds.includes(id);
  const linkedLabel = (u: SerializedUser) =>
    (celebrationOptions && u.coupleId
      ? celebrationOptions.find((c) => c.id === u.coupleId)?.title
      : undefined) ??
    u.professionalId ??
    u.coupleId ??
    "—";
  const t = useTranslations("settings.users");
  const tCommon = useTranslations("common");
  const [dialog, setDialog] = useState<DialogState>(null);

  // Shared by the desktop table and the mobile cards.
  const rowActions = (u: SerializedUser) =>
    canManage(u._id) ? (
      <div className="flex items-center justify-end gap-4">
        <button
          type="button"
          onClick={() => setDialog({ mode: "edit", user: u })}
          title={t("edit")}
          aria-label={t("edit")}
          className="text-muted transition-colors hover:text-accent-dark"
        >
          <Pencil size={16} />
        </button>
        <DeleteUserButton action={deleteUserAction.bind(null, u._id)} />
      </div>
    ) : null;

  return (
    <div>
      <PageHeader
        title={t("title")}
        action={
          <button
            type="button"
            onClick={() => setDialog({ mode: "create" })}
            className="rounded-md bg-accent-dark px-4 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
          >
            {t("newUser")}
          </button>
        }
      />

      <MobileCards
        items={users}
        getKey={(u) => u._id}
        title={(u) => u.displayName}
        subtitle={(u) => <span className="break-all">{u.username}</span>}
        fields={[
          { label: t("table.role"), render: (u) => t(`roles.${u.role}`) },
          { label: t("table.linkedId"), render: (u) => linkedLabel(u), hidden: (u) => linkedLabel(u) === "—" },
        ]}
        actions={(u) => rowActions(u)}
      />
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <table className="data-table w-full min-w-[640px] text-sm">
          <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-4 py-3">{t("table.name")}</th>
              <th className="px-4 py-3">{t("table.username")}</th>
              <th className="px-4 py-3">{t("table.role")}</th>
              <th className="px-4 py-3">{t("table.linkedId")}</th>
              <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u._id} className="odd:bg-surface even:bg-accent-soft/15">
                <td className="px-4 py-3 text-foreground">{u.displayName}</td>
                <td className="px-4 py-3 text-muted">{u.username}</td>
                <td className="px-4 py-3 text-foreground">
                  {t(`roles.${u.role}`)}
                </td>
                <td className="px-4 py-3 text-muted">{linkedLabel(u)}</td>
                <td className="px-4 py-3">{rowActions(u)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <FormDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.mode === "edit" ? t("editTitle") : t("newUser")}
      >
        {dialog?.mode === "create" && (
          <UserForm
            action={createUserAction}
            mode="create"
            celebrationOptions={celebrationOptions}
          />
        )}
        {dialog?.mode === "edit" && (
          <UserForm
            key={dialog.user._id}
            action={updateUserAction.bind(null, dialog.user._id)}
            mode="edit"
            initialUser={dialog.user}
            celebrationOptions={celebrationOptions}
          />
        )}
      </FormDialog>
    </div>
  );
}

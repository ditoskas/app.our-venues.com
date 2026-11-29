"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import FormDialog from "@/components/FormDialog";
import MobileCards from "@/components/MobileCards";
import SubscriptionPackageForm from "./SubscriptionPackageForm";
import DeleteSubscriptionPackageButton from "./DeleteSubscriptionPackageButton";
import {
  createSubscriptionPackageAction,
  updateSubscriptionPackageAction,
  deleteSubscriptionPackageAction,
} from "./actions";

export interface SerializedSubscriptionPackage {
  _id: string;
  name: string;
  description: string;
  maxUsers: number;
  maxBronzeCelebrations: number;
  maxSilverCelebrations: number;
  maxGoldCelebrations: number;
}

type DialogState =
  | { mode: "create" }
  | { mode: "edit"; pkg: SerializedSubscriptionPackage }
  | null;

export default function SubscriptionPackagesManager({
  packages,
}: {
  packages: SerializedSubscriptionPackage[];
}) {
  const t = useTranslations("settings.subscriptionPackages");
  const tCommon = useTranslations("common");
  const [dialog, setDialog] = useState<DialogState>(null);

  // Shared by the desktop table and the mobile cards.
  const rowActions = (pkg: SerializedSubscriptionPackage) => (
    <div className="flex items-center justify-end gap-4">
      <button
        type="button"
        onClick={() => setDialog({ mode: "edit", pkg })}
        title={t("edit")}
        aria-label={t("edit")}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <Pencil size={16} />
      </button>
      <DeleteSubscriptionPackageButton action={deleteSubscriptionPackageAction.bind(null, pkg._id)} />
    </div>
  );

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
            {t("newPackage")}
          </button>
        }
      />

      <MobileCards
        items={packages}
        getKey={(pkg) => pkg._id}
        title={(pkg) => pkg.name}
        fields={[
          { label: t("table.maxUsers"), render: (pkg) => pkg.maxUsers },
          { label: t("table.maxBronzeCelebrations"), render: (pkg) => pkg.maxBronzeCelebrations },
          { label: t("table.maxSilverCelebrations"), render: (pkg) => pkg.maxSilverCelebrations },
          { label: t("table.maxGoldCelebrations"), render: (pkg) => pkg.maxGoldCelebrations },
        ]}
        actions={(pkg) => rowActions(pkg)}
      />
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <table className="data-table w-full min-w-[720px] text-sm">
          <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-4 py-3">{t("table.name")}</th>
              <th className="px-4 py-3">{t("table.maxUsers")}</th>
              <th className="px-4 py-3">{t("table.maxBronzeCelebrations")}</th>
              <th className="px-4 py-3">{t("table.maxSilverCelebrations")}</th>
              <th className="px-4 py-3">{t("table.maxGoldCelebrations")}</th>
              <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {packages.map((pkg) => (
              <tr key={pkg._id} className="odd:bg-surface even:bg-accent-soft/15">
                <td className="px-4 py-3 text-foreground">{pkg.name}</td>
                <td className="px-4 py-3 text-muted">{pkg.maxUsers}</td>
                <td className="px-4 py-3 text-muted">{pkg.maxBronzeCelebrations}</td>
                <td className="px-4 py-3 text-muted">{pkg.maxSilverCelebrations}</td>
                <td className="px-4 py-3 text-muted">{pkg.maxGoldCelebrations}</td>
                <td className="px-4 py-3">{rowActions(pkg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <FormDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.mode === "edit" ? t("editTitle") : t("newPackage")}
      >
        {dialog?.mode === "create" && (
          <SubscriptionPackageForm action={createSubscriptionPackageAction} mode="create" />
        )}
        {dialog?.mode === "edit" && (
          <SubscriptionPackageForm
            key={dialog.pkg._id}
            action={updateSubscriptionPackageAction.bind(null, dialog.pkg._id)}
            mode="edit"
            initialPackage={dialog.pkg}
          />
        )}
      </FormDialog>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, ExternalLink, Pencil, Mail, Smartphone, Copy, Check } from "lucide-react";
import { Link } from "@/i18n/navigation";
import PageHeader from "@/components/PageHeader";
import FormDialog from "@/components/FormDialog";
import Pagination, { PAGE_SIZE } from "@/components/Pagination";
import type { ProfessionalOption } from "@/components/ProfessionalPicker";
import CelebrationForm from "./CelebrationForm";
import DeleteCelebrationButton from "./DeleteCelebrationButton";
import ArchiveCelebrationButton from "./ArchiveCelebrationButton";
import { ArchiveDownloadLink, ArchiveStatusText } from "./ArchiveStatus";
import {
  archiveCelebrationAction,
  createCelebrationAction,
  deleteCelebrationAction,
  updateCelebrationAction,
} from "./actions";
import type { Role } from "@/lib/users";
import type { CelebrationType } from "@/lib/celebrations";
import { formatMB } from "@/lib/plans";
import type { ArchiveInfo } from "@/lib/archive";

export interface SerializedSpouse {
  firstName: string;
  lastName: string;
  email?: string;
  mobile?: string;
}

// Storage figures for the list's Storage column (Root/Professional only).
// `quotaBytes` is the celebration's own cap (unset = shares the
// professional's total); the professional figures are its owner's totals.
export interface CelebrationStorage {
  usedBytes: number;
  quotaBytes?: number;
  professionalUsedBytes: number;
  professionalQuotaBytes: number;
}

export interface SerializedCelebration {
  _id: string;
  guid: string;
  title: string;
  type: CelebrationType;
  professionalId: string;
  husband: SerializedSpouse;
  wife: SerializedSpouse;
  storageQuotaMB?: number;
  price?: number;
  archive: ArchiveInfo;
  // Missing when the bucket couldn't be read (or for a Couple).
  storage?: CelebrationStorage;
}

type DialogState =
  | { mode: "create" }
  | { mode: "edit"; celebration: SerializedCelebration }
  | null;

function fullName(spouse: SerializedSpouse): string {
  return `${spouse.firstName} ${spouse.lastName}`;
}

function spouseSearchText(spouse: SerializedSpouse): string {
  return [spouse.firstName, spouse.lastName, spouse.email, spouse.mobile]
    .filter(Boolean)
    .join(" ");
}

export default function CelebrationsManager({
  celebrations,
  role,
  professionals,
}: {
  celebrations: SerializedCelebration[];
  role: Role;
  professionals: ProfessionalOption[];
}) {
  const t = useTranslations("celebrations");
  const tTypes = useTranslations("celebrations.types");
  const tCommon = useTranslations("common");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const professionalName = (id: string) =>
    professionals.find((p) => p._id === id)?.companyName ?? "—";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return celebrations;
    return celebrations.filter((c) => {
      const haystack = [
        c.title,
        c.guid,
        tTypes(c.type),
        spouseSearchText(c.husband),
        spouseSearchText(c.wife),
        professionalName(c.professionalId),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- professionalName/tTypes depend only on the stable `professionals` prop
  }, [celebrations, query, professionals]);

  // Client-side pages of the (searched) list. Clamped, so deleting the last
  // row of the last page simply shows the new last page.
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div>
      <PageHeader
        title={t("title")}
        middle={
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={t("searchPlaceholder")}
            className="input"
          />
        }
        action={
          // Couples manage their existing celebration; only Root/Professional create.
          role === "Couple" ? undefined : (
            <button
              type="button"
              onClick={() => setDialog({ mode: "create" })}
              className="rounded-md bg-accent-dark px-4 py-2 text-sm font-medium tracking-wide text-white transition-opacity hover:opacity-90"
            >
              {t("newCelebration")}
            </button>
          )
        }
      />

      {filtered.length === 0 && (
        <p className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center text-sm text-muted">
          {t("noResults")}
        </p>
      )}

      {/* Phones: one card per celebration, everything visible, scrolling only
          up and down. */}
      <ul className="flex flex-col gap-4 md:hidden">
        {pageItems.map((c) => (
          <li key={c._id} className="rounded-lg border border-border bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/celebrations/${c._id}`} className="font-serif text-lg leading-snug text-foreground hover:text-accent-dark">
                  {c.title}
                </Link>
                <div className="mt-0.5 text-xs text-muted">{tTypes(c.type)}</div>
              </div>
            </div>
            <div className="mt-1 break-all">
              <GuidCell guid={c.guid} />
            </div>
            <ArchiveStatusText info={c.archive} />

            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm">
              <div>
                <dt className="mb-0.5 text-xs tracking-wide text-muted uppercase">{t("table.husband")}</dt>
                <dd><SpouseCell spouse={c.husband} /></dd>
              </div>
              <div>
                <dt className="mb-0.5 text-xs tracking-wide text-muted uppercase">{t("table.wife")}</dt>
                <dd><SpouseCell spouse={c.wife} /></dd>
              </div>
              {role === "Root" && (
                <div>
                  <dt className="mb-0.5 text-xs tracking-wide text-muted uppercase">{t("table.professional")}</dt>
                  <dd className="text-muted">{professionalName(c.professionalId)}</dd>
                </div>
              )}
              {role !== "Couple" && (
                <div>
                  <dt className="mb-0.5 text-xs tracking-wide text-muted uppercase">{t("table.storage")}</dt>
                  <dd><StorageCell storage={c.storage} /></dd>
                </div>
              )}
            </dl>

            <div className="mt-4 border-t border-border pt-3">
              <RowActions celebration={c} role={role} onEdit={() => setDialog({ mode: "edit", celebration: c })} />
            </div>
          </li>
        ))}
      </ul>

      {filtered.length > 0 && (
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <table className="data-table w-full min-w-[720px] text-sm">
          <thead className="bg-accent-soft/40 text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-4 py-3">{t("table.title")}</th>
              <th className="px-4 py-3">{t("table.type")}</th>
              <th className="px-4 py-3">{t("table.husband")}</th>
              <th className="px-4 py-3">{t("table.wife")}</th>
              {role === "Root" && (
                <th className="px-4 py-3">{t("table.professional")}</th>
              )}
              {role !== "Couple" && <th className="px-4 py-3">{t("table.storage")}</th>}
              <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pageItems.map((c) => (
              <tr key={c._id} className="odd:bg-surface even:bg-accent-soft/15">
                <td className="px-4 py-3">
                  <div className="text-foreground">{c.title}</div>
                  <GuidCell guid={c.guid} />
                  <ArchiveStatusText info={c.archive} />
                </td>
                <td className="px-4 py-3 text-muted">{tTypes(c.type)}</td>
                <td className="px-4 py-3">
                  <SpouseCell spouse={c.husband} />
                </td>
                <td className="px-4 py-3">
                  <SpouseCell spouse={c.wife} />
                </td>
                {role === "Root" && (
                  <td className="px-4 py-3 text-muted">
                    {professionalName(c.professionalId)}
                  </td>
                )}
                {role !== "Couple" && (
                  <td className="px-4 py-3">
                    <StorageCell storage={c.storage} />
                  </td>
                )}
                <td className="px-4 py-3">
                  <RowActions celebration={c} role={role} onEdit={() => setDialog({ mode: "edit", celebration: c })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      <Pagination page={currentPage} pageCount={pageCount} total={filtered.length} onChange={setPage} />

      <FormDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.mode === "edit" ? t("editTitle") : t("newCelebration")}
      >
        {dialog?.mode === "create" && (
          <CelebrationForm
            action={createCelebrationAction}
            mode="create"
            role={role}
            professionals={professionals}
          />
        )}
        {dialog?.mode === "edit" && (
          <CelebrationForm
            key={dialog.celebration._id}
            action={updateCelebrationAction.bind(null, dialog.celebration._id)}
            mode="edit"
            role={role}
            professionals={professionals}
            initialCelebration={dialog.celebration}
          />
        )}
      </FormDialog>
    </div>
  );
}

// The row's actions, shared by the desktop table and the mobile cards.
function RowActions({
  celebration: c,
  role,
  onEdit,
}: {
  celebration: SerializedCelebration;
  role: Role;
  onEdit: () => void;
}) {
  const t = useTranslations("celebrations");
  return (
    <div className="flex flex-wrap items-center justify-end gap-4">
      <Link
        href={`/celebrations/${c._id}`}
        title={t("view")}
        aria-label={t("view")}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <Eye size={16} />
      </Link>
      {/* The public site via its permanent link. A plain <a> on purpose: the
          localized Link would prefix /el/ and open the admin page instead.
          Same-origin, so it works locally and on app.our-venues.com alike. */}
      <a
        href={`/celebrations/${c.guid}`}
        target="_blank"
        rel="noopener noreferrer"
        title={t("openSite")}
        aria-label={t("openSite")}
        className="text-muted transition-colors hover:text-accent-dark"
      >
        <ExternalLink size={16} />
      </a>
      {c.archive.status === "archived" && <ArchiveDownloadLink celebrationId={c._id} iconOnly />}
      {/* Archived / being archived = read-only: no edit. */}
      {c.archive.status === "none" && (
        <button
          type="button"
          onClick={onEdit}
          title={t("edit")}
          aria-label={t("edit")}
          className="text-muted transition-colors hover:text-accent-dark"
        >
          <Pencil size={16} />
        </button>
      )}
      {/* Root / the Professional archive; a Couple only downloads. */}
      {role !== "Couple" && (c.archive.status === "none" || c.archive.status === "failed") && (
        <ArchiveCelebrationButton
          action={archiveCelebrationAction.bind(null, c._id)}
          retry={c.archive.status === "failed"}
        />
      )}
      <DeleteCelebrationButton action={deleteCelebrationAction.bind(null, c._id)} />
    </div>
  );
}

// Bar = this celebration's usage against its own cap, or against the
// professional's total when it has none ("shared"). Because both limits
// apply, a cap can be unreachable when the professional's total is nearly
// full: the note shows the real space left in that case.
function StorageCell({ storage }: { storage?: CelebrationStorage }) {
  const t = useTranslations("celebrations.storage");
  if (!storage) return <span className="text-xs text-muted">—</span>;

  const { usedBytes, quotaBytes, professionalUsedBytes, professionalQuotaBytes } = storage;
  const limit = quotaBytes ?? professionalQuotaBytes;
  const ratio = limit > 0 ? Math.min(usedBytes / limit, 1) : usedBytes ? 1 : 0;
  const barColor = ratio >= 0.9 ? "bg-red-500" : "bg-accent";
  const professionalFree = Math.max(professionalQuotaBytes - professionalUsedBytes, 0);
  const cappedByProfessional =
    quotaBytes !== undefined && usedBytes < quotaBytes && usedBytes + professionalFree < quotaBytes;

  return (
    <div className="flex min-w-36 flex-col gap-1 text-xs">
      <span className="text-muted">
        {formatMB(usedBytes)} / {formatMB(limit)}
        {quotaBytes === undefined && <span className="ml-1 italic">({t("shared")})</span>}
      </span>
      <span className="h-1.5 w-full overflow-hidden rounded bg-accent-soft/30">
        <span className={`block h-full ${barColor}`} style={{ width: `${ratio * 100}%` }} />
      </span>
      {cappedByProfessional && (
        <span className="text-amber-700">{t("professionalLeft", { free: formatMB(professionalFree) })}</span>
      )}
    </div>
  );
}

function GuidCell({ guid }: { guid: string }) {
  const t = useTranslations("celebrations");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(guid);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can fail (permissions, insecure context) — the
      // GUID is still visible to select/copy by hand, so just no-op.
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? t("guidCopied") : t("copyGuid")}
      aria-label={copied ? t("guidCopied") : t("copyGuid")}
      className="mt-1 flex items-center gap-1 font-mono text-xs text-accent-dark transition-colors hover:text-accent"
    >
      {copied ? <Check size={11} /> : <Copy size={11} />}
      {guid}
    </button>
  );
}

function SpouseCell({ spouse }: { spouse: SerializedSpouse }) {
  return (
    <div>
      <div className="text-foreground">{fullName(spouse)}</div>
      <div className="mt-1 flex flex-col gap-0.5 text-xs">
        {spouse.mobile && (
          <a
            href={`tel:${spouse.mobile}`}
            className="flex items-center gap-1.5 text-muted transition-colors hover:text-accent-dark"
          >
            <Smartphone size={11} />
            {spouse.mobile}
          </a>
        )}
        {spouse.email && (
          <a
            href={`mailto:${spouse.email}`}
            className="flex items-center gap-1.5 text-muted transition-colors hover:text-accent-dark"
          >
            <Mail size={11} />
            {spouse.email}
          </a>
        )}
      </div>
    </div>
  );
}

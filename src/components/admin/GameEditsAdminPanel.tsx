"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { ArrowRight, CheckCircle, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { Link } from "@/i18n/navigation";
import { formatDate, htmlToText } from "@/lib/utils";
import { changedFields, type GameEditField, type GameEditRow } from "@/lib/game-edits";
import type { Screenshot, Video } from "@/types";

export type AdminGameEditRow = GameEditRow & { submitter?: { username: string; display_name: string | null } | null };

const IMAGE_FIELDS: GameEditField[] = ["header_image", "capsule_image"];

/** A short, readable version of one field's value for the before/after view. */
function Value({ field, value }: { field: GameEditField; value: unknown }) {
  const t = useTranslations("admin.edits");
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return <span className="text-eg-muted italic">{t("empty")}</span>;
  if (IMAGE_FIELDS.includes(field) && typeof value === "string") {
    return <span className="relative block aspect-[460/215] w-40 overflow-hidden border border-eg-border"><Image src={value} alt="" fill sizes="160px" className="object-cover" /></span>;
  }
  if (field === "screenshots" && Array.isArray(value)) {
    const shots = value as Screenshot[];
    return (
      <span className="flex flex-wrap gap-1">
        {shots.slice(0, 8).map((shot, index) => <span key={`${shot.path_thumbnail}-${index}`} className="relative block h-10 w-16 overflow-hidden border border-eg-border"><Image src={shot.path_thumbnail} alt="" fill sizes="64px" className="object-cover" /></span>)}
        {shots.length > 8 && <span className="self-center text-[11px] text-eg-muted">+{shots.length - 8}</span>}
      </span>
    );
  }
  if (field === "videos" && Array.isArray(value)) return <span>{(value as Video[]).map((video) => video.name).join(", ")}</span>;
  if (Array.isArray(value)) return <span>{value.join(", ")}</span>;
  if (typeof value === "boolean") return <span>{value ? t("yes") : t("no")}</span>;
  if (typeof value === "object") {
    const req = value as { minimum?: string; recommended?: string };
    return <span className="whitespace-pre-line">{[req.minimum, req.recommended].filter(Boolean).join("\n—\n")}</span>;
  }
  const text = field.startsWith("long_description") ? htmlToText(String(value)) : String(value);
  return <span className="whitespace-pre-line">{text.length > 600 ? `${text.slice(0, 600)}…` : text}</span>;
}

/** Admin > Edits: changes owners proposed for their live games (migration 025). */
export function GameEditsAdminPanel({ initialEdits, tableMissing, locale }: { initialEdits: AdminGameEditRow[]; tableMissing: boolean; locale: string }) {
  const t = useTranslations("admin.edits");
  const [edits, setEdits] = useState(initialEdits);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<{ id: string; reason: string } | null>(null);

  const review = async (edit: AdminGameEditRow, action: "approve" | "reject", reason?: string) => {
    setBusy(edit.id);
    const res = await fetch(`/api/admin/game-edits/${edit.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason }),
    }).catch(() => null);
    setBusy(null);
    const body = (await res?.json().catch(() => ({}))) as { ok?: boolean; error?: string } | undefined;
    if (!res?.ok || !body?.ok) {
      toast.error(body?.error === "already_listed" ? t("conflict") : t("failed"));
      return;
    }
    setEdits((prev) => prev.filter((item) => item.id !== edit.id));
    setRejecting(null);
    toast.success(action === "approve" ? t("approved") : t("rejected"));
  };

  return (
    <section className="border border-eg-border bg-eg-card p-4 sm:p-5">
      <p className="text-[11px] uppercase tracking-[0.14em] text-eg-muted">{t("label")}</p>
      <h2 className="mt-1 font-bold text-eg-heading">{t("title")}</h2>
      <p className="mt-1 text-xs text-eg-muted">{t("desc")}</p>
      {tableMissing ? <p className="mt-4 border border-eg-gold/40 bg-eg-gold/5 p-3 text-xs text-eg-text-sub">{t("missing")}</p>
        : edits.length === 0 ? <p className="py-8 text-center text-sm text-eg-muted">{t("none")}</p> : (
          <div className="mt-4 space-y-4">
            {edits.map((edit) => {
              const fields = changedFields(edit);
              return (
                <article key={edit.id} className="border border-eg-border p-3 sm:p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-eg-heading">{edit.games?.title ?? t("unknown_game")}</h3>
                    {edit.games?.slug && <Link href={`/games/${edit.games.slug}`} className="text-xs text-eg-gold hover:underline">{t("view_live")}</Link>}
                    <span className="ms-auto text-xs text-eg-muted">
                      {t("by", { name: edit.submitter?.display_name || edit.submitter?.username || "?" })} · {formatDate(edit.updated_at, locale)}
                    </span>
                  </div>
                  {fields.length === 0 ? <p className="mt-3 text-xs text-eg-muted">{t("no_changes")}</p> : (
                    <dl className="mt-3 divide-y divide-eg-border border-y border-eg-border">
                      {fields.map((field) => (
                        <div key={field} className="grid gap-2 py-2.5 text-xs sm:grid-cols-[9rem_1fr_auto_1fr] sm:items-start">
                          <dt className="font-semibold text-eg-text">{t(`fields.${field}`)}</dt>
                          <dd className="min-w-0 break-words text-eg-text-sub line-through decoration-eg-red/60"><Value field={field} value={edit.games?.[field]} /></dd>
                          <ArrowRight size={13} className="hidden text-eg-muted sm:block rtl:rotate-180" aria-hidden="true" />
                          <dd className="min-w-0 break-words text-eg-heading"><Value field={field} value={edit.changes[field]} /></dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {rejecting?.id === edit.id && (
                    <div className="mt-3">
                      <Textarea rows={2} maxLength={1000} value={rejecting.reason} onChange={(event) => setRejecting({ id: edit.id, reason: event.target.value })} placeholder={t("reason_placeholder")} aria-label={t("reason_placeholder")} autoFocus />
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {rejecting?.id === edit.id ? (
                      <>
                        <Button size="sm" variant="danger" loading={busy === edit.id} onClick={() => review(edit, "reject", rejecting.reason.trim() || undefined)}>{t("confirm_reject")}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setRejecting(null)}>{t("cancel")}</Button>
                      </>
                    ) : (
                      <>
                        <Button size="sm" className="gap-1" loading={busy === edit.id} onClick={() => review(edit, "approve")}><CheckCircle size={13} aria-hidden="true" />{t("approve")}</Button>
                        <Button size="sm" variant="secondary" className="gap-1" onClick={() => setRejecting({ id: edit.id, reason: "" })}><XCircle size={13} aria-hidden="true" />{t("reject")}</Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import type { ContactMessage, ContactReply } from "@/types";

/**
 * The signed-in user's Contact page messages with the team's replies (migration 024).
 * The user can answer once the team has replied. `refreshKey` reloads the list
 * after a new message is sent.
 */
export function MyMessages({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const t = useTranslations("contact");
  const tAdmin = useTranslations("admin");
  const locale = useLocale();
  const [messages, setMessages] = useState<ContactMessage[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("contact_messages")
      .select("*, contact_replies(*)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "contact_replies", ascending: true })
      .limit(20)
      .then(({ data, error }) => {
        // Before migration 024 the embed fails; the list then shows as empty.
        if (cancelled) return;
        const rows = error ? [] : (data as ContactMessage[]);
        setMessages(rows);
        // Arriving from the reply notice: the section only exists once loaded.
        if (window.location.hash === "#my-messages") {
          requestAnimationFrame(() => document.getElementById("my-messages")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        }
        // Reading the thread here clears the "new reply" notice (migration 026).
        if (rows.some((m) => (m.contact_replies ?? []).some((r) => r.from_admin && !r.seen_at))) {
          void fetch("/api/contact/seen", { method: "POST" }).then(() => window.dispatchEvent(new Event("eg:replies-seen")));
        }
      });
    return () => { cancelled = true; };
  }, [userId, refreshKey]);

  const sendReply = async (messageId: string) => {
    const body = (drafts[messageId] ?? "").trim();
    if (body.length < 2) return;
    setSending(messageId);
    const response = await fetch(`/api/contact/${messageId}/reply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    }).catch(() => null);
    setSending(null);
    const result = response?.ok ? await response.json() as { reply: ContactReply } : null;
    if (!result) { toast.error(t("reply_failed")); return; }
    setMessages((prev) => (prev ?? []).map((m) => (m.id === messageId
      ? { ...m, status: "new", contact_replies: [...(m.contact_replies ?? []), result.reply] }
      : m)));
    setDrafts((prev) => ({ ...prev, [messageId]: "" }));
    toast.success(t("reply_sent"));
  };

  if (!messages) return null;

  return (
    <section id="my-messages" className="mt-6 max-w-2xl scroll-mt-24 border border-eg-border bg-eg-card p-4">
      <h2 className="text-[13px] font-semibold text-eg-heading">{t("my_messages")}</h2>
      <p className="mt-1 text-xs text-eg-muted">{t("my_messages_desc")}</p>
      {messages.length === 0 ? <p className="mt-3 text-xs text-eg-muted">{t("no_my_messages")}</p> : (
        <div className="mt-4 space-y-3">
          {messages.map((message) => {
            const replies = message.contact_replies ?? [];
            const answered = replies.some((reply) => reply.from_admin);
            return (
              <article key={message.id} className={`border p-3 ${answered ? "border-eg-gold/40" : "border-eg-border"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-eg-heading">{message.subject}</p>
                  <span className="ms-auto text-[11px] text-eg-muted">{formatDate(message.created_at, locale)}</span>
                </div>
                <ol className="mt-2 space-y-2.5">
                  <li>
                    <p className="text-[11px] font-semibold text-eg-text">{t("you")}</p>
                    <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-eg-text-sub">{message.message}</p>
                  </li>
                  {replies.map((reply) => (
                    <li key={reply.id} className={reply.from_admin ? "border-s-2 border-eg-gold ps-2.5" : ""}>
                      <p className="text-[11px] text-eg-muted">
                        <span className={reply.from_admin ? "font-semibold text-eg-gold" : "font-semibold text-eg-text"}>{reply.from_admin ? t("team") : t("you")}</span>
                        {" · "}{formatDate(reply.created_at, locale)}
                      </p>
                      <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-eg-text-sub">{reply.body}</p>
                    </li>
                  ))}
                </ol>
                {answered ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                    <Textarea
                      rows={2}
                      maxLength={2000}
                      className="flex-1"
                      value={drafts[message.id] ?? ""}
                      onChange={(event) => setDrafts((prev) => ({ ...prev, [message.id]: event.target.value }))}
                      placeholder={t("reply_placeholder")}
                      aria-label={tAdmin("reply")}
                    />
                    <Button size="sm" loading={sending === message.id} disabled={(drafts[message.id] ?? "").trim().length < 2} onClick={() => sendReply(message.id)}>{t("reply_send")}</Button>
                  </div>
                ) : <p className="mt-2 text-[11px] text-eg-muted">{t("awaiting_reply")}</p>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { Mail, X } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { useAuthStore } from "@/store/auth";
import { createClient } from "@/lib/supabase/client";
import { usePrefersReducedMotion } from "@/lib/hooks/useCarousel";

interface Unseen { count: number; subject: string; latestId: string }

const DISMISS_KEY = "eg:reply-notice-dismissed";

/**
 * Tells a signed-in user the team replied to their Contact page message
 * (replies with no seen_at, migration 026). Shows once they are past the
 * landing entrance, not on the Contact page itself (reading there clears it).
 * Closing it hides it for this visit until another reply arrives.
 */
export function ReplyNotice() {
  const t = useTranslations("contact");
  const pathname = usePathname();
  const { profile } = useAuthStore();
  const reducedMotion = usePrefersReducedMotion();
  const [unseen, setUnseen] = useState<Unseen | null>(null);
  // Read on the client only; nothing shows before the signed-in profile loads anyway.
  const [dismissed, setDismissed] = useState<string | null>(() => (typeof window === "undefined" ? null : sessionStorage.getItem(DISMISS_KEY)));
  const hidden = pathname === "/" || pathname.startsWith("/contact");

  useEffect(() => {
    if (!profile || hidden) return;
    let cancelled = false;
    const load = () => createClient()
      .from("contact_replies")
      .select("id, created_at, contact_messages!inner(user_id, subject)")
      .eq("contact_messages.user_id", profile.id)
      .eq("from_admin", true)
      .is("seen_at", null)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (cancelled) return;
        // Before migration 026 (no seen_at) the query fails and nothing shows.
        if (error || !data?.length) { setUnseen(null); return; }
        const latest = data[0] as unknown as { id: string; contact_messages: { subject: string } | { subject: string }[] };
        const message = Array.isArray(latest.contact_messages) ? latest.contact_messages[0] : latest.contact_messages;
        setUnseen({ count: data.length, subject: message?.subject ?? "", latestId: latest.id });
      });
    void load();
    const onSeen = () => { if (!cancelled) setUnseen(null); };
    window.addEventListener("eg:replies-seen", onSeen);
    return () => { cancelled = true; window.removeEventListener("eg:replies-seen", onSeen); };
  }, [profile, hidden]);

  const show = !!profile && !hidden && !!unseen && dismissed !== unseen.latestId;

  const dismiss = () => {
    if (!unseen) return;
    sessionStorage.setItem(DISMISS_KEY, unseen.latestId);
    setDismissed(unseen.latestId);
  };

  return (
    <AnimatePresence>
      {show && unseen && (
        <motion.aside
          role="status"
          aria-live="polite"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: reducedMotion ? 0 : 0.35, delay: reducedMotion ? 0 : 0.6 }}
          className="fixed bottom-4 start-4 z-50 w-[calc(100%-2rem)] max-w-sm border border-eg-gold/50 bg-eg-card p-4 shadow-2xl shadow-black/40"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-eg-gold/15 text-eg-gold">
              <Mail size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-eg-heading">{t("notice_title", { count: unseen.count })}</p>
              {unseen.subject && <p className="mt-0.5 truncate text-xs text-eg-text-sub">{t("notice_subject", { subject: unseen.subject })}</p>}
              <Link
                href="/contact#my-messages"
                className="mt-3 inline-flex h-8 items-center rounded-sm bg-eg-gold px-3 text-xs font-semibold text-eg-darker transition-colors hover:bg-eg-accent-hover"
              >
                {t("notice_cta")}
              </Link>
            </div>
            <button type="button" onClick={dismiss} aria-label={t("notice_close")} className="shrink-0 text-eg-muted transition-colors hover:text-eg-heading">
              <X size={16} />
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

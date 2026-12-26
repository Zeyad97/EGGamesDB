"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useAuthStore } from "@/store/auth";

/**
 * A game that is not public. Signed-in visitors are sent to /preview, which
 * shows the game to its owner and admins, and says "not found" to anyone else.
 */
export default function GameNotFound() {
  const t = useTranslations("games");
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { profile } = useAuthStore();

  useEffect(() => {
    if (profile && slug) router.replace(`/preview/${slug}`);
  }, [profile, slug, router]);

  return (
    <div className="store-container py-16 text-center">
      <h1 className="text-lg font-semibold text-eg-heading">{t("not_found_title")}</h1>
      <p className="mt-2 text-xs text-eg-text-sub">{t("not_found_text")}</p>
      <Link href="/games" className="mt-4 inline-flex h-8 items-center rounded-sm border border-eg-border px-3 text-xs text-eg-text hover:text-eg-heading">{t("all_games")}</Link>
    </div>
  );
}

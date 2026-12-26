import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { GameDetailClient } from "@/components/games/GameDetailClient";
import type { Game } from "@/types";

interface PreviewPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

/** A game that is not live yet, as its owner and admins see it. Live games open on their public page. */
export default async function PreviewPage({ params }: PreviewPageProps) {
  const { locale, slug } = await params;
  const game = await ownedGame(slug);
  if (!game) notFound();
  if (game.status === "approved") redirect(`/${locale}/games/${game.slug}`);
  return <GameDetailClient game={game} reviews={[]} relatedGames={[]} locale={locale} />;
}

/** The signed-in owner's (or an admin's) game (RLS returns it only to them), or null. */
async function ownedGame(slug: string): Promise<Game | null> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase
      .from("games")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    return (data as Game | null) ?? null;
  } catch {
    return null;
  }
}

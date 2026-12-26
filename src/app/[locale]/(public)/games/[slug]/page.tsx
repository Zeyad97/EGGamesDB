import { cache } from "react";
import { notFound } from "next/navigation";
import { slugify } from "@/lib/utils";
import { createPublicClient, keepLastGoodPage } from "@/lib/supabase/server";
import { GameDetailClient } from "@/components/games/GameDetailClient";
import { DEMO_GAMES, findDemoGame } from "@/lib/demo-games";
import type { Game, GameReview } from "@/types";
import { buildAlternates, SITE_URL } from "@/lib/site";

// Saved page: refreshed by src/lib/revalidate.ts when something changes, and at least this often.
export const revalidate = 604800;

// None at build time: each game page is saved on its first visit.
export function generateStaticParams() {
  return [];
}

/** The approved game, shared by the metadata and the page. */
const getGame = cache(async (slug: string): Promise<Game | null> => {
  try {
    const { data, error } = await createPublicClient()
      .from("games")
      .select("*, profiles!games_developer_id_fkey(*)")
      .eq("slug", slug)
      .eq("status", "approved")
      .maybeSingle();
    if (error) throw error;
    return (data as Game | null) ?? null;
  } catch (error) {
    keepLastGoodPage(error);
    return null;
  }
});

interface GamePageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: GamePageProps) {
  const { slug, locale } = await params;
  const game = await getGame(slug);
  if (game) {
    const title = locale === "ar" && game.title_ar ? game.title_ar : game.title;
    const description = locale === "ar" && game.short_description_ar ? game.short_description_ar : game.short_description;
    const image = game.header_image ? [{ url: game.header_image, alt: title }] : [];
    return {
      title,
      description,
      alternates: buildAlternates(locale, `/games/${slug}`),
      openGraph: { title, description, images: image },
      twitter: { card: "summary_large_image", title, description, images: image.map((item) => item.url) },
    };
  }

  const demo = findDemoGame(slug);
  // Not public: a 404 (owners and admins are sent to /preview by not-found.tsx). Never index it.
  if (!demo) return { robots: { index: false, follow: false } };
  const title = locale === "ar" && demo.title_ar ? demo.title_ar : demo.title;
  const description = locale === "ar" && demo.short_description_ar ? demo.short_description_ar : demo.short_description;
  const image = demo.header_image ? [{ url: demo.header_image, alt: title }] : [];
  return {
    title,
    description,
    alternates: buildAlternates(locale, `/games/${slug}`),
    robots: { index: false, follow: false },
    openGraph: { title, description, images: image },
    twitter: { card: "summary_large_image", title, description, images: image.map((item) => item.url) },
  };
}

export default async function GamePage({ params }: GamePageProps) {
  const { slug, locale } = await params;

  // Real rows always win: query Supabase first.
  const game = await getGame(slug);

  if (!game) {
    // Demo fallback: render the static listing with the other demos as
    // related games. No review/view database writes for demos.
    const demo = findDemoGame(slug);
    if (!demo) notFound();
    const relatedGames = DEMO_GAMES.filter((other) => other.slug !== slug);
    return (
      <GameDetailClient
        game={demo}
        reviews={[]}
        relatedGames={relatedGames as Partial<Game>[]}
        locale={locale}
      />
    );
  }

  const supabase = createPublicClient();

  let reviews: GameReview[] = [];
  let relatedGames: Partial<Game>[] = [];
  let studioSlug: string | null = null;
  try {
    const [{ data: reviewRows }, { data: relatedRows }, { data: studioRow }] = await Promise.all([
      supabase
        .from("game_reviews")
        .select("*, profiles(username, display_name, avatar_url)")
        .eq("game_id", game.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("games")
        .select(
          "id, slug, title, title_ar, header_image, capsule_image, short_description, developer_name, average_rating, rating_count, genres, tags, is_free, price_usd, status"
        )
        .eq("status", "approved")
        .eq("platform", game.platform ?? "steam")
        .neq("slug", slug)
        .limit(6),
      // Games link to studios by name (case-insensitive); public reads see approved studios only.
      supabase
        .from("studios")
        .select("slug")
        .ilike("name", game.developer_name.replace(/[\\%_]/g, (char) => `\\${char}`))
        .limit(1)
        .maybeSingle(),
    ]);
    reviews = (reviewRows ?? []) as GameReview[];
    relatedGames = (relatedRows ?? []) as Partial<Game>[];
    // No registered studio: approved games still have a studio page built from the developer name.
    studioSlug = (studioRow as { slug: string } | null)?.slug ?? (game.status === "approved" ? slugify(game.developer_name) || null : null);
  } catch {
    // Reviews/related are non-critical: render the game without them.
  }

  const localizedName = locale === "ar" && game.title_ar ? game.title_ar : game.title;
  const localizedDescription = locale === "ar" && game.short_description_ar ? game.short_description_ar : game.short_description;
  const gameUrl = `${SITE_URL}/${locale}/games/${game.slug}`;
  const mobile = game.platform === "mobile";
  // Store pages the game is listed on, for schema.org offers and sameAs.
  const storeLinks = [game.steam_url, game.itch_url, game.google_play_url, game.app_store_url].filter((link): link is string => Boolean(link));
  const catalog = game.platform === "mobile"
    ? { name: locale === "ar" ? "ألعاب الموبايل" : "Mobile Games", path: "mobile" }
    : game.platform === "itch"
      ? { name: locale === "ar" ? "ألعاب itch.io" : "itch.io Games", path: "itch" }
      : { name: locale === "ar" ? "الألعاب" : "Games", path: "games" };
  const videoGameSchema = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: localizedName,
    ...(game.title_ar ? { alternateName: game.title_ar } : {}),
    description: localizedDescription,
    ...(game.header_image ? { image: game.header_image } : {}),
    url: gameUrl,
    ...(game.genres?.length ? { genre: game.genres } : {}),
    gamePlatform: mobile ? "Mobile" : "PC",
    operatingSystem: mobile
      ? [game.google_play_url && "Android", game.app_store_url && "iOS"].filter(Boolean).join(", ")
      : [game.windows_requirements && "Windows", game.mac_requirements && "macOS", game.linux_requirements && "Linux"].filter(Boolean).join(", ") || "Windows",
    ...(game.release_date ? { datePublished: game.release_date } : {}),
    author: { "@type": "Organization", name: game.developer_name },
    ...(game.publisher ? { publisher: { "@type": "Organization", name: game.publisher } } : {}),
    countryOfOrigin: { "@type": "Country", name: "Egypt" },
    inLanguage: locale === "ar" ? ["ar", "en"] : ["en", "ar"],
    ...(game.is_free || game.price_usd !== null ? { offers: { "@type": "Offer", price: game.is_free ? 0 : game.price_usd, priceCurrency: "USD", availability: "https://schema.org/InStock", url: storeLinks[0] ?? gameUrl } } : {}),
    ...(game.rating_count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: game.average_rating, ratingCount: game.rating_count, bestRating: 10, worstRating: 1 } } : {}),
    ...(storeLinks.length ? { sameAs: storeLinks.length === 1 ? storeLinks[0] : storeLinks } : {}),
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "EGGameDB", item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: catalog.name, item: `${SITE_URL}/${locale}/${catalog.path}` },
      { "@type": "ListItem", position: 3, name: localizedName, item: gameUrl },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(videoGameSchema).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema).replace(/</g, "\\u003c") }} />
      <GameDetailClient game={game as Game} reviews={reviews ?? []} relatedGames={relatedGames} locale={locale} studioSlug={studioSlug} />
    </>
  );
}

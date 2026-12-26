import { getTranslations } from "next-intl/server";
import { CatalogPage } from "@/components/games/CatalogPage";
import { buildAlternates } from "@/lib/site";

// Saved page: refreshed by src/lib/revalidate.ts when something changes, and at least this often.
export const revalidate = 21600;

interface GamesPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: GamesPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return {
    title: t("games_title"),
    description: t("games_description"),
    alternates: buildAlternates(locale, "/games"),
  };
}

/** Steam catalog. itch.io games are listed on /itch. */
export default async function GamesPage({ params }: GamesPageProps) {
  const { locale } = await params;
  return <CatalogPage locale={locale} sp={{}} platform="steam" />;
}

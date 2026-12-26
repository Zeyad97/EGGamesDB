import { getTranslations } from "next-intl/server";
import { CatalogPage } from "@/components/games/CatalogPage";
import { buildAlternates } from "@/lib/site";

// Saved page: refreshed by src/lib/revalidate.ts when something changes, and at least this often.
export const revalidate = 21600;

interface ItchGamesPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: ItchGamesPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return {
    title: t("itch_title"),
    description: t("itch_description"),
    alternates: buildAlternates(locale, "/itch"),
  };
}

/** itch.io catalog, kept separate from the Steam catalog on /games. */
export default async function ItchGamesPage({ params }: ItchGamesPageProps) {
  const { locale } = await params;
  return <CatalogPage locale={locale} sp={{}} platform="itch" />;
}

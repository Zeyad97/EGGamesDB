import { notFound } from "next/navigation";
import { CatalogPage, catalogMetadata, platformOf } from "@/components/games/CatalogPage";

// Searches, filters and sorting: /games?genre=... is rewritten here (next.config.ts).
export const dynamic = "force-dynamic";

interface BrowsePageProps {
  params: Promise<{ locale: string; catalog: string }>;
  searchParams: Promise<Record<string, string>>;
}

export async function generateMetadata({ params }: BrowsePageProps) {
  const { locale, catalog } = await params;
  return catalogMetadata(locale, catalog);
}

export default async function BrowsePage({ params, searchParams }: BrowsePageProps) {
  const { locale, catalog } = await params;
  const platform = platformOf(catalog);
  if (!platform) notFound();
  return <CatalogPage locale={locale} sp={await searchParams} platform={platform} />;
}

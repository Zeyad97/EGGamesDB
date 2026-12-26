import { notFound } from "next/navigation";
import { CatalogPage, catalogMetadata, platformOf } from "@/components/games/CatalogPage";

// Saved pages 2, 3, ... of a catalog: /games?page=2 is rewritten here (next.config.ts).
export const revalidate = 21600;

interface CatalogPageNumberProps {
  params: Promise<{ locale: string; catalog: string; page: string }>;
}

// None at build time: each page is saved on its first visit.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: CatalogPageNumberProps) {
  const { locale, catalog } = await params;
  return catalogMetadata(locale, catalog);
}

export default async function CatalogPageNumber({ params }: CatalogPageNumberProps) {
  const { locale, catalog, page } = await params;
  const platform = platformOf(catalog);
  if (!platform || !/^[1-9]\d{0,2}$/.test(page)) notFound();
  return <CatalogPage locale={locale} sp={{ page }} platform={platform} />;
}

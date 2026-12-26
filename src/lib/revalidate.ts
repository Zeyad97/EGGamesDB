import "server-only";
import { revalidatePath } from "next/cache";
import { routing } from "@/i18n/routing";
import { slugify } from "@/lib/utils";

/**
 * Public pages are saved and served from the CDN (see `revalidate` in each
 * page). Call these after a change so visitors see it on their next visit.
 */

function refresh(path: string) {
  for (const locale of routing.locales) revalidatePath(`/${locale}${path}`);
}

/** Pages that list games or studios. */
export function refreshCatalog() {
  for (const path of ["", "/store", "/games", "/itch", "/mobile", "/developers", "/about"]) refresh(path);
  revalidatePath("/[locale]/(public)/browse/[catalog]/[page]", "page");
  revalidatePath("/sitemap.xml");
}

/** One game's page, its developer's page and, unless only its reviews changed, the lists. */
export function refreshGame(game: { slug: string; developer_name?: string | null }, { lists = true }: { lists?: boolean } = {}) {
  refresh(`/games/${game.slug}`);
  if (!lists) return;
  const studio = game.developer_name ? slugify(game.developer_name) : "";
  if (studio) refresh(`/developers/studio/${studio}`);
  refreshCatalog();
}

export function refreshStudio(slug: string) {
  refresh(`/developers/studio/${slug}`);
  refresh("/developers");
}

export function refreshDeveloper(username: string) {
  refresh(`/developers/${username}`);
  refresh("/developers");
}

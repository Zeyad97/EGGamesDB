import type { GameFilters } from "@/types";

type CatalogQuery = Pick<GameFilters, "search" | "genre" | "tag" | "sortBy" | "page">;

/**
 * Address of a catalog ("/games", "/itch" or "/mobile") with filters or a page.
 *
 * In-app links go straight to the /browse routes. Addresses like
 * /games?genre=Puzzle still open (next.config.ts rewrites them), but on an
 * in-app click the router can treat them as the saved /games page it already
 * has, and then the list does not change.
 */
export function catalogHref(basePath: string, { search, genre, tag, sortBy, page }: CatalogQuery = {}): string {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (genre) params.set("genre", genre);
  if (tag) params.set("tag", tag);
  if (sortBy && sortBy !== "created_at") params.set("sort", sortBy);
  const number = page && page > 1 ? page : null;
  if (!params.size) return number ? `/browse${basePath}/${number}` : basePath;
  if (number) params.set("page", String(number));
  return `/browse${basePath}?${params}`;
}

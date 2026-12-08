/**
 * Changes an owner proposes for a live game (migration 025). The columns are
 * the ones gameFieldsFromSubmission builds; approving copies only these.
 */
export const GAME_EDIT_FIELDS = [
  "platform", "title", "title_ar", "short_description", "short_description_ar",
  "long_description", "long_description_ar", "steam_app_id", "steam_url", "itch_url",
  "google_play_url", "app_store_url", "tags", "genres", "release_date", "coming_soon",
  "developer_name", "publisher", "is_free", "price_usd", "header_image", "capsule_image",
  "screenshots", "videos", "windows_requirements", "mac_requirements", "linux_requirements",
] as const;

export type GameEditField = (typeof GAME_EDIT_FIELDS)[number];

export interface GameEditRow {
  id: string;
  game_id: string;
  submitted_by: string | null;
  changes: Partial<Record<GameEditField, unknown>>;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  updated_at: string;
  games?: { title: string; slug: string } & Partial<Record<GameEditField, unknown>>;
}

const empty = (value: unknown) => value == null || value === "" || (Array.isArray(value) && value.length === 0);

/** Fields whose proposed value differs from the live game. */
export function changedFields(edit: GameEditRow): GameEditField[] {
  const live: Partial<Record<GameEditField, unknown>> = edit.games ?? {};
  return GAME_EDIT_FIELDS.filter((key) => {
    if (!(key in edit.changes)) return false;
    const next = edit.changes[key];
    const current = live[key];
    if (empty(next) && empty(current)) return false;
    return JSON.stringify(next) !== JSON.stringify(current);
  });
}

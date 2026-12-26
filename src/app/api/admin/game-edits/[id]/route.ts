import { NextRequest, NextResponse } from "next/server";
import { refreshGame } from "@/lib/revalidate";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { sendEmail } from "@/lib/email";
import { gameEditReviewedEmail } from "@/lib/email/templates";
import { GAME_EDIT_FIELDS } from "@/lib/game-edits";

const bodySchema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(1000).optional(),
});

/**
 * POST /api/admin/game-edits/:id: an admin approves or rejects changes an owner
 * proposed for a live game (migration 025). Approving copies the stored columns
 * onto the game; either way the owner is emailed.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if ("status" in auth) return NextResponse.json({ error: "Forbidden" }, { status: auth.status });
  if (!(await enforceRateLimit(request, "admin-game-edit", 30))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 30 reviews/minute." }, { status: 429 });
  }

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { action, reason } = parsed.data;

  const admin = createAdminClient();
  const { data: edit } = await admin.from("game_edits").select("id, game_id, submitted_by, changes, status").eq("id", id).maybeSingle();
  if (!edit) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (edit.status !== "pending") return NextResponse.json({ error: "Already reviewed" }, { status: 409 });
  const { data: game } = await admin.from("games").select("id, title, slug, status, developer_name").eq("id", edit.game_id).maybeSingle();
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  if (action === "approve") {
    // Only whitelisted columns, even though the server wrote `changes` itself.
    const changes = edit.changes as Record<string, unknown>;
    const update = Object.fromEntries(GAME_EDIT_FIELDS.filter((key) => key in changes).map((key) => [key, changes[key]]));
    const { error } = await admin.from("games").update(update).eq("id", game.id);
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "already_listed" }, { status: 409 });
      console.error("Game edit apply failed", error.code, error.message);
      return NextResponse.json({ error: "Could not apply the changes." }, { status: 500 });
    }
    refreshGame(game);
  }

  const { error: reviewError } = await admin.from("game_edits").update({
    status: action === "approve" ? "approved" : "rejected",
    rejection_reason: action === "reject" ? reason || null : null,
    reviewed_by: auth.actor.id,
    reviewed_at: new Date().toISOString(),
  }).eq("id", edit.id);
  if (reviewError) return NextResponse.json({ error: reviewError.message }, { status: 500 });

  let emailed = false;
  if (edit.submitted_by) {
    const { data: recipient } = await admin.auth.admin.getUserById(edit.submitted_by);
    const to = recipient?.user?.email;
    const title = action === "approve" ? String((edit.changes as { title?: string }).title ?? game.title) : game.title;
    if (to) emailed = (await sendEmail(gameEditReviewedEmail({ to, gameTitle: title, gameSlug: game.slug, approved: action === "approve", note: reason || null }))).sent;
  }
  return NextResponse.json({ ok: true, emailed });
}

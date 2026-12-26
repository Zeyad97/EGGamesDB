import { NextResponse, type NextRequest } from "next/server";
import { refreshGame } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { gameSubmissionSchema } from "@/lib/validators/game";
import { gameFieldsFromSubmission } from "@/lib/game-fields";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";

// PATCH /api/games/:id — owner or admin edits a submission.
// Owners may move draft -> pending, pending -> draft, or resubmit
// rejected -> pending. Only draft/pending are accepted from the client.
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!isAllowedStateChangeOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await enforceRateLimit(req, "games-update", 10))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 10 requests/minute." }, { status: 429 });
  }

  const { id } = await ctx.params;
  if (!id) return NextResponse.json({ error: "Missing game id" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: existing } = await supabase
    .from("games")
    .select("id, developer_id, status")
    .eq("id", id)
    .single();
  // Non-owners/non-admins cannot read non-approved rows, so a missing row is
  // reported as 404 without leaking its existence.
  if (!existing) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const isAdmin = !!profile && ["admin", "super_admin"].includes(profile.role);
  const isOwner = existing.developer_id === user.id;
  if (!isOwner && !isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  // Owners of a live game propose changes instead (see below); other statuses can't be edited.
  const proposeEdit = !isAdmin && existing.status === "approved";
  if (!isAdmin && !proposeEdit && !["draft", "pending", "rejected"].includes(existing.status)) {
    return NextResponse.json({ error: "Only draft, pending, rejected, or live games can be edited" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = gameSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;

  if (proposeEdit) {
    // The live page stays as it is; the changes wait in game_edits (migration 025)
    // for an admin. A newer proposal replaces the one still waiting.
    const admin = createAdminClient();
    const changes = gameFieldsFromSubmission(data);
    const { data: waiting } = await admin.from("game_edits").select("id").eq("game_id", id).eq("status", "pending").maybeSingle();
    const { error: editError } = waiting
      ? await admin.from("game_edits").update({ changes, submitted_by: user.id, updated_at: new Date().toISOString() }).eq("id", waiting.id)
      : await admin.from("game_edits").insert({ game_id: id, submitted_by: user.id, changes });
    if (editError) {
      console.error("Game edit save failed", editError.code, editError.message);
      return NextResponse.json({ error: "Could not save your changes. Try again." }, { status: 500 });
    }
    return NextResponse.json({ pendingEdit: true }, { status: 202 });
  }
  // An admin edit keeps the game's status (an approved game stays live);
  // owners save a draft or send it for review.
  const status = isAdmin && existing.status !== "draft"
    ? existing.status
    : (body as { draft?: unknown }).draft === true ? "draft" : "pending";
  if (!isAdmin && status !== existing.status) {
    const allowed =
      (existing.status === "draft" && status === "pending") ||
      (existing.status === "pending" && status === "draft") ||
      (existing.status === "rejected" && status === "pending");
    if (!allowed) return NextResponse.json({ error: "Invalid status transition" }, { status: 400 });
  }

  // Whitelisted columns only: developer_id, reviewed_*, spotlight_at,
  // counters, and rejection_reason are never accepted from the body.
  const update: Record<string, unknown> = {
    ...gameFieldsFromSubmission(data),
    status,
  };
  // Clear the moderator's reason when a rejected game is resubmitted; the
  // database trigger permits this only on rejected -> pending.
  if (existing.status === "rejected" && status === "pending") {
    update.rejection_reason = null;
  }

  const { data: game, error } = await supabase
    .from("games")
    .update(update)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "This game is already listed on EGGameDB." }, { status: 409 });
    console.error("Game save failed", error.code, error.message);
    return NextResponse.json({ error: "Could not save the game. Try again." }, { status: 500 });
  }

  if (game.status === "approved") refreshGame(game);
  return NextResponse.json({ game }, { status: 200 });
}

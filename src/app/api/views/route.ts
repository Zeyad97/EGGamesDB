import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";

/**
 * POST /api/views: counts a view of an approved game (1 per visitor per game per
 * 15 minutes). Game pages are saved, so the browser reports the view. Anonymous
 * visitors cannot call the database function; the service role does.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = z.object({ game: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (await enforceRateLimit(request, `view:${parsed.data.game}`, 1, 900)) {
    const { error } = await createAdminClient().rpc("increment_view_count_server", { game_id: parsed.data.game });
    if (error) console.error("View count failed", error.code, error.message);
  }
  return new NextResponse(null, { status: 204 });
}

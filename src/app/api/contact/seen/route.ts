import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";

/**
 * POST /api/contact/seen: the signed-in user has read the team's replies to
 * their Contact page messages (migration 026), so the "new reply" notice stops.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await enforceRateLimit(request, "contact-seen", 30))) return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const { data: messages } = await admin.from("contact_messages").select("id").eq("user_id", user.id);
  const ids = (messages ?? []).map((message) => message.id);
  if (ids.length) {
    await admin.from("contact_replies").update({ seen_at: new Date().toISOString() })
      .in("message_id", ids).eq("from_admin", true).is("seen_at", null);
  }
  return NextResponse.json({ ok: true });
}

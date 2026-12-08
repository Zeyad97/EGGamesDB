import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const bodySchema = z.object({ body: z.string().trim().min(2).max(2000) });

/**
 * POST /api/contact/:id/reply: the sender of a Contact page message answers
 * an admin's reply. Only allowed once an admin has replied, and it marks the
 * message as new again so it shows up in the admin inbox.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await enforceRateLimit(request, "contact-reply", 5))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 5 replies/minute." }, { status: 429 });
  }

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a reply first." }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // RLS returns only the user's own messages, so someone else's id is a 404.
  const { data: message } = await supabase.from("contact_messages").select("id").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404 });

  const admin = createAdminClient();
  const { data: replies } = await admin.from("contact_replies").select("from_admin").eq("message_id", id);
  if (!(replies ?? []).some((reply) => reply.from_admin)) {
    return NextResponse.json({ error: "Wait for a reply before answering." }, { status: 409 });
  }
  if ((replies ?? []).length >= 50) return NextResponse.json({ error: "This conversation is full. Send a new message." }, { status: 409 });

  const { data: reply, error } = await admin
    .from("contact_replies")
    .insert({ message_id: id, author_id: user.id, from_admin: false, body: parsed.data.body })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await admin.from("contact_messages").update({ status: "new" }).eq("id", id);
  return NextResponse.json({ reply });
}

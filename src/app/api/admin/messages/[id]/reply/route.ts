import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { sendEmail } from "@/lib/email";
import { contactReplyEmail } from "@/lib/email/templates";

const bodySchema = z.object({ body: z.string().trim().min(2).max(5000) });

/**
 * POST /api/admin/messages/:id/reply: an admin answers a Contact page message.
 * The reply is saved to the thread the sender sees on the Contact page and is
 * emailed to the sender's account address (not the typed one, which is unverified).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if ("status" in auth) return NextResponse.json({ error: "Forbidden" }, { status: auth.status });
  if (!(await enforceRateLimit(request, "admin-contact-reply", 20))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 20 replies/minute." }, { status: 429 });
  }

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a reply first." }, { status: 400 });

  const admin = createAdminClient();
  const { data: message } = await admin.from("contact_messages").select("id, user_id, subject").eq("id", id).maybeSingle();
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404 });

  const { data: reply, error } = await admin
    .from("contact_replies")
    .insert({ message_id: message.id, author_id: auth.actor.id, from_admin: true, body: parsed.data.body })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await admin.from("contact_messages").update({ status: "resolved" }).eq("id", message.id);

  let emailed = false;
  if (message.user_id) {
    const { data: recipient } = await admin.auth.admin.getUserById(message.user_id);
    const to = recipient?.user?.email;
    if (to) emailed = (await sendEmail(contactReplyEmail({ to, subject: message.subject, reply: parsed.data.body }))).sent;
  }
  return NextResponse.json({ reply, emailed });
}

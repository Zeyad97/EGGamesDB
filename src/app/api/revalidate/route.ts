import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { refreshCatalog, refreshDeveloper, refreshGame, refreshStudio } from "@/lib/revalidate";

const slug = z.string().min(1).max(200).regex(/^[\w-]+$/);
const bodySchema = z.union([
  z.object({ game: slug }).strict(),
  z.object({ studio: slug }).strict(),
  z.object({ developer: slug }).strict(),
  z.object({ catalog: z.literal(true) }).strict(),
]);

/** POST /api/revalidate: a signed-in user refreshes the saved page they just changed. Lists are for admins. */
export async function POST(request: NextRequest) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await enforceRateLimit(request, "revalidate", 20))) return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const target = parsed.data;
  if ("catalog" in target) {
    const { data: actor } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (actor?.role !== "admin" && actor?.role !== "super_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    refreshCatalog();
  } else if ("game" in target) refreshGame({ slug: target.game }, { lists: false });
  else if ("studio" in target) refreshStudio(target.studio);
  else refreshDeveloper(target.developer);
  return NextResponse.json({ ok: true });
}

import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { GameSubmissionForm } from "@/components/games/GameSubmissionForm";
import { formDataFromGame } from "@/lib/game-form-data";
import type { Game } from "@/types";

interface SubmitPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ platform?: string; edit?: string }>;
}

export async function generateMetadata({ params }: SubmitPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "submission" });
  return { title: t("title") };
}

export default async function SubmitPage({ params, searchParams }: SubmitPageProps) {
  const { locale } = await params;
  // /submit?platform=itch or ?platform=mobile opens the form on that option (linked from those catalogs).
  // /submit?edit=<slug> edits one of the account's own games (linked from the dashboard and previews).
  const { platform: requested, edit } = await searchParams;
  const defaultPlatform = requested === "itch" || requested === "mobile" ? requested : "steam";
  const t = await getTranslations({ locale, namespace: "submission" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  const canSubmit = !!profile && ["contributor", "admin", "super_admin"].includes(profile.role);
  // Before migration 016 there is no owner_id column; the query then just returns nothing.
  const { data: ownStudio } = canSubmit && user
    ? await supabase.from("studios").select("name").eq("owner_id", user.id).maybeSingle()
    : { data: null };

  // Only the owner's own games load here; admins edit any game from the admin panel.
  const editSlug = edit?.trim().slice(0, 200);
  const { data: editRow } = canSubmit && user && editSlug
    ? await supabase.from("games").select("*").eq("slug", editSlug).eq("developer_id", user.id).maybeSingle()
    : { data: null };
  const editGame = editRow as Game | null;
  // A live game is edited as a proposal for the admins (migration 025). The form
  // opens on the proposal still waiting, if any, so the owner keeps working on it.
  const { data: pendingEdit } = editGame?.status === "approved"
    ? await supabase.from("game_edits").select("changes").eq("game_id", editGame.id).eq("status", "pending").maybeSingle()
    : { data: null };
  const formGame = editGame && pendingEdit?.changes ? { ...editGame, ...(pendingEdit.changes as Partial<Game>) } : editGame;

  if (canSubmit && editSlug && !editGame) {
    // Not the account's game.
    return (
      <div className="min-h-screen">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <section className="border border-eg-border bg-eg-card p-6">
            <h1 className="text-2xl font-black text-eg-heading">{t("edit_missing_title")}</h1>
            <p className="mt-2 text-eg-text-sub">{t("edit_missing_desc")}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/dashboard" className="inline-flex rounded bg-eg-gold px-4 py-2 font-semibold text-black">{t("back_to_dashboard")}</Link>
            </div>
          </section>
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-screen">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {canSubmit && editGame ? (
          <GameSubmissionForm
            locale={locale}
            gameId={editGame.id}
            defaultPlatform={formGame?.platform ?? "steam"}
            initialData={formDataFromGame(formGame ?? editGame)}
            liveEdit={editGame.status === "approved" ? { pending: !!pendingEdit } : undefined}
          />
        ) : canSubmit ? <GameSubmissionForm locale={locale} defaultDeveloperName={ownStudio?.name ?? undefined} defaultPlatform={defaultPlatform} /> : (
          <section className="border border-eg-border bg-eg-card p-6">
            <h1 className="text-2xl font-black text-eg-heading">{t("developer_only")}</h1>
            <p className="mt-2 text-eg-text-sub">{t("studio_only_desc")}</p>
            <Link href="/profile" className="mt-5 inline-flex rounded bg-eg-gold px-4 py-2 font-semibold text-black">{t("go_profile")}</Link>
          </section>
        )}
      </div>
    </div>
  );
}

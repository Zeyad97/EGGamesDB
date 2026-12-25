"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { Lock, Mail } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { safeNextPath } from "@/lib/utils";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import { loginSchema, type LoginInput } from "@/lib/validators/auth";

export default function LoginPage() {
  const t = useTranslations("auth");
  const tv = useTranslations("validation");
  const validationError = (message?: string) =>
    message && tv.has(message) ? tv(message as never) : message;
  const searchParams = useSearchParams();
  const confirmFailed = searchParams.get("error") === "confirm_failed";
  const emailConfirmed = searchParams.get("confirmed") === "1";
  // The page that sent the user here (set by proxy.ts), or the home page.
  const next = safeNextPath(searchParams.get("next")) ?? "/";
  const router = useRouter();
  const supabase = createClient();
  const locale = useLocale();
  const [loading, setLoading] = useState(false);
  // Set when the password is right but the email was never confirmed.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginInput) => {
    setLoading(true);
    setUnconfirmedEmail(null);
    const { error } = await supabase.auth.signInWithPassword(data);
    setLoading(false);

    if (error) {
      if (error.code === "email_not_confirmed") {
        setUnconfirmedEmail(data.email);
      } else if (error.code === "invalid_credentials") {
        toast.error(t("invalid_credentials"));
      } else {
        toast.error(error.status === 429 ? t("reset_rate_limited") : t("auth_error"));
      }
      return;
    }

    toast.success(t("login_success"));
    // No router.refresh() here: it cancels the navigation and leaves the user
    // on the login page. The destination renders fresh with the new session.
    router.replace(next);
  };

  const resendConfirmation = async () => {
    if (!unconfirmedEmail) return;
    setResending(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: unconfirmedEmail,
      options: { emailRedirectTo: `${window.location.origin}/api/auth/callback?locale=${locale}&next=/profile` },
    });
    setResending(false);
    if (error) toast.error(error.status === 429 ? t("reset_rate_limited") : t("auth_error"));
    else toast.success(t("confirmation_resent"));
  };

  return (
    <div className="flex justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-lg font-semibold text-eg-heading">{t("login")}</h1>
        <p className="mt-1 text-xs text-eg-muted">{t("login_subtitle")}</p>
        {confirmFailed && (
          <p role="alert" className="mt-3 border border-red-400/40 bg-red-400/10 p-3 text-xs leading-5 text-red-200">
            {t("confirm_failed")}
          </p>
        )}
        {emailConfirmed && (
          <p role="status" className="mt-3 border border-eg-blue/40 bg-eg-blue/10 p-3 text-xs leading-5 text-eg-text-sub">
            {t("email_confirmed_login")}
          </p>
        )}

        {unconfirmedEmail && (
          <div role="alert" className="mt-3 border border-eg-gold/40 bg-eg-gold/10 p-3 text-xs leading-5 text-eg-text-sub">
            <p>{t("email_not_confirmed")}</p>
            <Button type="button" size="sm" loading={resending} onClick={resendConfirmation} className="mt-2">
              {t("resend_confirmation")}
            </Button>
          </div>
        )}

        <div className="mt-4 border border-eg-border bg-eg-card p-4">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <Input
              label={t("email")}
              type="email"
              placeholder={t("email_placeholder")}
              prefix={<Mail size={14} />}
              error={validationError(errors.email?.message)}
              {...register("email")}
            />
            <Input
              label={t("password")}
              type="password"
              placeholder={t("password_placeholder")}
              prefix={<Lock size={14} />}
              error={validationError(errors.password?.message)}
              {...register("password")}
            />

            <div className="flex justify-end">
              <Link href="/forgot-password" className="text-[11px] text-eg-blue transition-colors hover:text-white">
                {t("forgot_password")}
              </Link>
            </div>

            <Button type="submit" loading={loading} className="w-full">
              {t("login")}
            </Button>
          </form>

          <p className="mt-4 border-t border-eg-border pt-3 text-xs text-eg-muted">
            {t("no_account")}{" "}
            <Link href="/register" className="text-eg-blue transition-colors hover:text-white">
              {t("register")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

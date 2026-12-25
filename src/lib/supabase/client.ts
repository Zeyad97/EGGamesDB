import { createBrowserClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// True once real credentials are in .env.local
export const supabaseConfigured =
  SUPABASE_URL.startsWith("https://") && SUPABASE_ANON_KEY.length > 20;

export function createClient() {
  return createBrowserClient(
    supabaseConfigured ? SUPABASE_URL : "https://placeholder.supabase.co",
    supabaseConfigured ? SUPABASE_ANON_KEY : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder"
  );
}

/**
 * Only for requesting a password reset email. The main client uses PKCE, whose
 * links work only in the browser that asked for them, so a reset requested in
 * Chrome and opened inside the Gmail app always failed as "expired". This one
 * sends a link that works in any browser: it returns to /reset-password with
 * the session in the URL fragment, which never reaches a server.
 */
export function createRecoveryClient() {
  return createSupabaseClient(
    supabaseConfigured ? SUPABASE_URL : "https://placeholder.supabase.co",
    supabaseConfigured ? SUPABASE_ANON_KEY : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder",
    {
      auth: {
        flowType: "implicit",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "eggamedb-recovery",
      },
    }
  );
}

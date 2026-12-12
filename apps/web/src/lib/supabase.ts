import type { SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

/** Optional backend: the app runs fully on-device until Supabase env vars are set. */
export const supabaseConfigured = !!(url && key);

let client: Promise<SupabaseClient> | null = null;

/** Lazily loads supabase-js only when it's configured, keeping the main bundle small. */
export function getSupabase(): Promise<SupabaseClient> | null {
  if (!supabaseConfigured) return null;
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    // PKCE: Google sends the browser back with a one-time ?code=, which supabase-js exchanges for a session.
    createClient(url!, key!, { auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true } }),
  );
  return client;
}

/** Anonymous auth gives every device a user id for RLS without a sign-up wall. */
export async function ensureUser() {
  const sb = await getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user;
  const { data: signed, error } = await sb.auth.signInAnonymously();
  if (error) return null;
  return signed.user;
}

/** Starts Google sign-in. Google returns to /auth/callback, which sends the user on to `next`. */
export async function signInWithGoogle(next = "/") {
  const sb = await getSupabase();
  if (!sb) throw new Error("Accounts aren't set up yet.");
  const redirectTo = `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  if (error) throw error;
}

export async function signOut() {
  const sb = await getSupabase();
  await sb?.auth.signOut();
}

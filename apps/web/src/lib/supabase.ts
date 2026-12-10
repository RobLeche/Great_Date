import type { SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

/** Optional backend: the app runs fully on-device until Supabase env vars are set. */
export const supabaseConfigured = !!(url && key);

let client: Promise<SupabaseClient> | null = null;

/** Lazily loads supabase-js only when it's configured, keeping the main bundle small. */
export function getSupabase(): Promise<SupabaseClient> | null {
  if (!supabaseConfigured) return null;
  client ??= import("@supabase/supabase-js").then(({ createClient }) => createClient(url!, key!));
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

import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getSupabase, supabaseConfigured } from "../lib/supabase";

interface AuthState {
  /** Any Supabase user, including the anonymous ones created for posting reviews */
  user: User | null;
  /** A real account (signed in with Google), not an anonymous session */
  account: User | null;
  ready: boolean;
  configured: boolean;
}

const Ctx = createContext<AuthState>({ user: null, account: null, ready: false, configured: supabaseConfigured });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!supabaseConfigured);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let unsub: (() => void) | undefined;
    sb.then((client) => {
      client.auth.getSession().then(({ data }) => {
        setUser(data.session?.user ?? null);
        setReady(true);
      });
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null);
        setReady(true);
      });
      unsub = () => data.subscription.unsubscribe();
    });
    return () => unsub?.();
  }, []);

  const account = user && !user.is_anonymous ? user : null;
  return <Ctx.Provider value={{ user, account, ready, configured: supabaseConfigured }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

export function displayName(u: User | null) {
  const m = (u?.user_metadata ?? {}) as { full_name?: string; name?: string };
  return m.full_name || m.name || u?.email?.split("@")[0] || "";
}

export function Avatar({ user, size = 32 }: { user: User; size?: number }) {
  const [failed, setFailed] = useState(false);
  const url = (user.user_metadata as { avatar_url?: string; picture?: string })?.avatar_url ?? (user.user_metadata as { picture?: string })?.picture;
  const initial = displayName(user).charAt(0).toUpperCase() || "?";
  if (!url || failed)
    return (
      <span className="bg-gd-gradient-soft grid place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size }} aria-hidden="true">
        {initial}
      </span>
    );
  return <img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(true)} className="rounded-full" />;
}

/** Google's standard "G" mark, for the sign-in button. */
export function GoogleMark({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

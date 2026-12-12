import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { DateMark } from "../components/Logo";
import { getSupabase } from "../lib/supabase";
import { safeNext } from "./Login";

/** Google sends people back here. supabase-js trades the ?code= for a session, then we move on. */
export default function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(params.get("error_description"));

  useEffect(() => {
    if (error) return;
    const sb = getSupabase();
    if (!sb) return setError("Accounts aren't set up yet.");
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      navigate(safeNext(params.get("next")), { replace: true });
    };
    let unsub: (() => void) | undefined;
    sb.then(async (client) => {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (session && !session.user.is_anonymous && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) finish();
      });
      unsub = () => data.subscription.unsubscribe();
      const { data: s, error: e } = await client.auth.getSession();
      if (e) setError(e.message);
      else if (s.session && !s.session.user.is_anonymous) finish();
    });
    const timer = setTimeout(() => !done && setError("Sign-in didn't finish. Please try again."), 10000);
    return () => {
      clearTimeout(timer);
      unsub?.();
    };
  }, [error, navigate, params]);

  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center" role="status" aria-live="polite">
      <div>
        <DateMark size={64} className="mx-auto animate-breathe" />
        {error ? (
          <>
            <p className="mt-4 font-display text-2xl">Sign-in didn't work</p>
            <p className="mt-1 text-sm text-base-content/70">{error}</p>
            <Link to="/login" className="btn btn-primary mt-4">Try again</Link>
          </>
        ) : (
          <p className="mt-4 font-display text-2xl">Signing you in…</p>
        )}
      </div>
    </div>
  );
}

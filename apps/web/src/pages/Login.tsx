import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { GoogleMark, useAuth } from "../components/Auth";
import { DateMark } from "../components/Logo";
import { signInWithGoogle } from "../lib/supabase";

// Which browser-side Supabase settings this build is missing (names only, never values).
const missing = [
  !import.meta.env.VITE_SUPABASE_URL && "VITE_SUPABASE_URL",
  !(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) && "VITE_SUPABASE_PUBLISHABLE_KEY",
].filter(Boolean) as string[];

/** Only allow in-app paths as the post-login destination. */
export function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/profile";
}

export default function Login() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const { account, ready, configured } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));

  if (ready && account) return <Navigate to={next} replace />;

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle(next); // the browser leaves for Google here
    } catch (e) {
      setError((e as Error).message || "Couldn't reach Google. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-4 py-10">
      <div className="w-full rounded-3xl bg-base-100 p-8 text-center shadow-sm">
        <DateMark size={56} className="mx-auto" />
        <h1 className="mt-4 text-4xl">Sign in or create an account</h1>
        <p className="mt-2 text-base-content/70">New here? Continuing with Google creates your account. Reviews you post will show your first name and last initial.</p>

        {configured ? (
          <button
            type="button"
            onClick={go}
            disabled={busy}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-5 font-medium text-[#1f1f1f] transition-shadow hover:shadow-md disabled:opacity-60"
          >
            {busy ? <span className="loading loading-spinner loading-sm" /> : <GoogleMark />}
            Continue with Google
          </button>
        ) : (
          <div className="mt-6 space-y-2 text-left">
            <div className="alert alert-info text-sm">Accounts aren't switched on yet. Everything else still works without one.</div>
            <details className="rounded-box bg-base-200 p-3 text-sm">
              <summary className="cursor-pointer font-medium">Site owner: how to switch accounts on</summary>
              <p className="mt-2 text-base-content/80">
                This build of the site didn't include the Supabase browser settings
                {missing.length > 0 && (
                  <>
                    {" "}(missing: <code className="rounded bg-base-100 px-1">{missing.join(", ")}</code>)
                  </>
                )}
                . In Netlify, add them under Site configuration → Environment variables, make sure their scope includes
                <strong> Builds</strong>, then trigger a new deploy.
              </p>
            </details>
          </div>
        )}

        {error && (
          <p className="mt-4 text-sm text-error" role="alert">
            {error}
          </p>
        )}

        <p className="mt-6 text-sm text-base-content/60">Your saved dates and favorites stay on this device for now.</p>
        <Link to="/plan" className="link link-primary mt-2 inline-block text-sm">
          Continue without an account
        </Link>
      </div>
    </div>
  );
}

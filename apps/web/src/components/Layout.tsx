import { BookmarkIcon, MapIcon, SparklesIcon, UserIcon, LightBulbIcon } from "@heroicons/react/24/outline";
import {
  BookmarkIcon as BookmarkSolid,
  MapIcon as MapSolid,
  SparklesIcon as SparklesSolid,
  UserIcon as UserSolid,
  LightBulbIcon as LightBulbSolid,
} from "@heroicons/react/24/solid";
import { motion } from "framer-motion";
import { Suspense } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Lockup } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { Avatar, displayName, useAuth } from "./Auth";

const TABS = [
  { to: "/plan", label: "Plan", Icon: SparklesIcon, Active: SparklesSolid },
  { to: "/explore", label: "Explore", Icon: MapIcon, Active: MapSolid },
  { to: "/ideas", label: "Ideas", Icon: LightBulbIcon, Active: LightBulbSolid },
  { to: "/saved", label: "Saved", Icon: BookmarkIcon, Active: BookmarkSolid },
  { to: "/profile", label: "Profile", Icon: UserIcon, Active: UserSolid },
];

export function Layout() {
  const loc = useLocation();
  const { account } = useAuth();
  const onAuthPage = loc.pathname === "/login" || loc.pathname.startsWith("/auth/");
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-primary btn-sm absolute left-2 top-2 z-[80] -translate-y-20 focus:translate-y-0">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-base-300/60 bg-base-100/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" aria-label="Great Date home">
            <Lockup />
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {TABS.map((t) => (
              <NavLink key={t.to} to={t.to} className={({ isActive }) => `btn btn-ghost btn-sm font-medium ${isActive ? "text-primary" : ""}`}>
                {t.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            {account ? (
              <Link to="/profile" className="btn btn-ghost btn-circle" aria-label={`Your account (${displayName(account)})`}>
                <Avatar user={account} size={30} />
              </Link>
            ) : (
              !onAuthPage && (
                <Link
                  to={`/login?next=${encodeURIComponent(loc.pathname)}`}
                  className="inline-flex min-h-9 items-center rounded-full border border-base-content/20 bg-base-100 px-4 text-sm font-semibold transition-colors hover:border-primary hover:text-primary"
                >
                  Sign in
                </Link>
              )
            )}
            <ThemeToggle />
            <Link to="/plan" className="btn btn-primary btn-sm hidden sm:inline-flex">
              Plan My Date
            </Link>
          </div>
        </div>
      </header>

        <motion.main
          id="main"
          key={loc.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
          className="flex-1 pb-24 md:pb-10"
        >
          <Suspense fallback={<div className="grid min-h-[50vh] place-items-center"><span className="loading loading-dots loading-lg text-primary" /></div>}>
            <Outlet />
          </Suspense>
        </motion.main>

      <footer className="hidden border-t border-base-300/60 py-8 text-center text-sm text-base-content/60 md:block">
        <p>Great Date · One plan. Tonight. Done.</p>
        <p className="mt-1">
          Place data © <a className="link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · Weather by{" "}
          <a className="link" href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>
        </p>
      </footer>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-base-300/60 bg-base-100/95 backdrop-blur md:hidden" aria-label="Tabs">
        <ul className="grid grid-cols-5">
          {TABS.map(({ to, label, Icon, Active }) => (
            <li key={to}>
              <NavLink to={to} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${isActive ? "text-primary" : "text-base-content/70"}`}>
                {({ isActive }) => (
                  <>
                    {isActive ? <Active className="size-6" /> : <Icon className="size-6" />}
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

import { MoonIcon, SunIcon } from "@heroicons/react/24/outline";
import { useState } from "react";

function current() {
  return document.documentElement.getAttribute("data-theme") === "greatdate-dark";
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(current);
  const toggle = () => {
    const next = dark ? "greatdate-light" : "greatdate-dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("gd-theme", next);
    } catch {
      /* private mode */
    }
    setDark(!dark);
  };
  return (
    <button type="button" onClick={toggle} className={`btn btn-ghost btn-circle ${className}`} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
      {dark ? <SunIcon className="size-6" /> : <MoonIcon className="size-6" />}
    </button>
  );
}

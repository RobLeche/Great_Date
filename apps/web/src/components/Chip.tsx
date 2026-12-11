import type { ReactNode } from "react";

export function Chip({ selected, onClick, children, icon }: { selected: boolean; onClick: () => void; children: ReactNode; icon?: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-all duration-[180ms] ease-out active:scale-95 ${
        selected
          ? "bg-gd-gradient-soft border-transparent text-white shadow-candle"
          : "border-base-300 bg-base-100 hover:border-caramel"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Kind = "success" | "info" | "error";
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: Kind }[]>([]);
  const push = useCallback((msg: string, kind: Kind = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toast toast-top toast-center z-[60] mt-16" aria-live="polite" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`alert ${t.kind === "error" ? "alert-error" : t.kind === "info" ? "alert-info" : "alert-success"} shadow-candle`}>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

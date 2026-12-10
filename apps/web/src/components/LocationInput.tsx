import { MapPinIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { currentPosition, geocode } from "../lib/geo";
import type { GeoPoint } from "../lib/types";

export function LocationInput({ value, onChange, label = "Where?" }: { value?: GeoPoint; onChange: (p: GeoPoint) => void; label?: string }) {
  const id = useId();
  const [q, setQ] = useState(value?.name ?? "");
  const [results, setResults] = useState<GeoPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [open, setOpen] = useState(false);

  useEffect(() => setQ(value?.name ?? ""), [value?.name]);

  useEffect(() => {
    if (!open || q.trim().length < 2 || q === value?.name) return setResults([]);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      geocode(q, ctl.signal)
        .then(setResults)
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, open, value?.name]);

  const locate = async () => {
    setBusy(true);
    setErr(undefined);
    try {
      const p = await currentPosition();
      onChange(p);
      setQ(p.name);
      setOpen(false);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          className="input input-lg w-full"
          placeholder="City, neighborhood or vacation spot"
          value={q}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-list`}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
        />
        <button type="button" className="btn btn-lg btn-outline" onClick={locate} disabled={busy} aria-label="Use my current location">
          {busy ? <span className="loading loading-spinner" /> : <MapPinIcon className="size-6" />}
        </button>
      </div>
      {err && <p className="mt-1 text-sm text-error">{err}</p>}
      {open && results.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="menu absolute z-30 mt-1 w-full rounded-box bg-base-100 p-1 shadow-xl">
          {results.map((r) => (
            <li key={`${r.lat},${r.lon}`}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onChange(r);
                  setQ(r.name);
                  setOpen(false);
                }}
              >
                <MapPinIcon className="size-4 opacity-60" /> {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

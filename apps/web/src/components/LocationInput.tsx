import { MapPinIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useRef, useState } from "react";
import { currentPosition, geocode, rememberChoice, resolvePlace } from "../lib/geo";
import type { GeoPoint } from "../lib/types";

interface Props {
  /** The place currently chosen (shown in the box) */
  value?: GeoPoint;
  /** Called with a resolved place: a picked suggestion, the device location, or (if resolveOnEnter) the typed text */
  onChange: (p: GeoPoint) => void;
  /** Called on every keystroke. Lets a form treat typed-but-unpicked text as the user's intent. */
  onTyping?: (text: string) => void;
  label?: string;
  placeholder?: string;
  /** Standalone use (Explore, Profile): Enter looks up the typed text. In a form, Enter submits instead. */
  resolveOnEnter?: boolean;
  /** Show an empty box when the value came from the device (so it's re-detected next time) */
  emptyForDevice?: boolean;
}

export function LocationInput({ value, onChange, onTyping, label = "Where?", placeholder = "City or neighborhood", resolveOnEnter = true, emptyForDevice = false }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(value?.fromDevice && emptyForDevice ? "" : (value?.name ?? ""));
  const [results, setResults] = useState<GeoPoint[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const canLocate = typeof navigator !== "undefined" && !!navigator.geolocation;

  // Keep the box in sync when the parent changes the value (e.g. profile loaded).
  useEffect(() => {
    if (value && !(value.fromDevice && emptyForDevice)) setQ(value.name);
  }, [value, emptyForDevice]);

  useEffect(() => {
    if (!open || q.trim().length < 2 || q === value?.name) return setResults([]);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      geocode(q, ctl.signal)
        .then((r) => {
          setResults(r);
          setActive(r.length ? 0 : -1);
        })
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, open, value?.name]);

  const choose = (p: GeoPoint) => {
    rememberChoice(p);
    onChange(p);
    setQ(p.name);
    onTyping?.(p.name);
    setOpen(false);
    setResults([]);
    setErr(undefined);
  };

  const locate = async () => {
    setBusy(true);
    setErr(undefined);
    try {
      choose(await currentPosition());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const lookUpTyped = async () => {
    setBusy(true);
    setErr(undefined);
    try {
      const hit = await resolvePlace(q);
      if (hit) choose(hit);
      else setErr(`We couldn't find "${q.trim()}". Try a nearby city.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // "Use my current location" shows as the first option while the box is empty.
  const showCurrent = open && canLocate && q.trim() === "";
  const options = showCurrent ? [] : results;

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && options.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp" && options.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + options.length) % options.length);
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter") {
      if (open && options.length) {
        e.preventDefault();
        choose(options[Math.max(active, 0)]);
      } else if (resolveOnEnter && q.trim()) {
        e.preventDefault();
        lookUpTyped();
      }
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            id={id}
            className="input input-lg w-full pr-10"
            placeholder={placeholder}
            value={q}
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open && (options.length > 0 || showCurrent)}
            aria-controls={listId}
            aria-activedescendant={open && active >= 0 && options[active] ? `${id}-opt-${active}` : undefined}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setErr(undefined);
              onTyping?.(e.target.value);
            }}
          />
          {q && (
            <button
              type="button"
              className="btn btn-ghost btn-circle btn-sm absolute right-2 top-1/2 -translate-y-1/2"
              aria-label="Clear location"
              onClick={() => {
                setQ("");
                setResults([]);
                onTyping?.("");
                inputRef.current?.focus();
              }}
            >
              <XMarkIcon className="size-5" />
            </button>
          )}
        </div>
        {canLocate && (
          <button type="button" className="btn btn-lg btn-outline" onClick={locate} disabled={busy} aria-label="Use my current location">
            {busy ? <span className="loading loading-spinner" /> : <MapPinIcon className="size-6" />}
          </button>
        )}
      </div>
      {err && (
        <p className="mt-1 text-sm text-error" role="alert">
          {err}
        </p>
      )}
      {(showCurrent || (open && options.length > 0)) && (
        <ul id={listId} role="listbox" className="menu absolute z-30 mt-1 w-full rounded-box bg-base-100 p-1 shadow-xl">
          {showCurrent && (
            <li>
              <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={locate}>
                <MapPinIcon className="size-4 text-primary" /> Use my current location
              </button>
            </li>
          )}
          {options.map((r, i) => (
            <li key={`${r.lat},${r.lon}`}>
              <button
                id={`${id}-opt-${i}`}
                type="button"
                role="option"
                aria-selected={i === active}
                className={i === active ? "menu-active" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(r)}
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

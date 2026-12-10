import { StarIcon } from "@heroicons/react/24/solid";

export function Stars({ value, label }: { value: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label ?? `${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} className={`size-4 ${i <= Math.round(value) ? "text-honey" : "text-base-300"}`} />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="rating rating-lg">
        {[1, 2, 3, 4, 5].map((i) => (
          <input
            key={i}
            type="radio"
            name={label}
            className="mask mask-heart bg-coral"
            aria-label={`${i} of 5`}
            checked={value === i}
            onChange={() => onChange(i)}
          />
        ))}
      </div>
    </fieldset>
  );
}

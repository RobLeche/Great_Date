export function DateMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="gd-fruit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7B3F1E" />
          <stop offset="60%" stopColor="#4A2311" />
          <stop offset="100%" stopColor="#7A1F3D" />
        </linearGradient>
      </defs>
      <path d="M32 6 C30 10 30 13 32 16 C34 13 36 10 32 6 Z" fill="#4F7942" />
      <ellipse cx="32" cy="38" rx="17" ry="23" fill="url(#gd-fruit)" />
      <path d="M25 30 C25 26 30 26 30 30 C30 26 35 26 35 30 C35 34 30 37 30 39 C30 37 25 34 25 30 Z" fill="#F6EAD7" opacity="0.85" />
      <path d="M40 24 C44 34 44 44 39 54" stroke="#E8A64B" strokeWidth="1.5" fill="none" opacity="0.5" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-2xl leading-none ${className}`}>
      <span className="text-deep-date dark:text-cream">Great </span>
      <span className="text-gd-gradient">Date</span>
    </span>
  );
}

export function Lockup() {
  return (
    <span className="inline-flex items-center gap-2" aria-label="Great Date">
      <DateMark size={30} />
      <Wordmark />
    </span>
  );
}

export function Price({ level, estimated }: { level: number; estimated?: boolean }) {
  return (
    <span className="font-semibold tabular-nums" title={estimated ? "Estimated price level" : "Price level"} aria-label={`Price level ${level} of 4${estimated ? ", estimated" : ""}`}>
      <span>{"$".repeat(level)}</span>
      <span className="opacity-25">{"$".repeat(4 - level)}</span>
    </span>
  );
}

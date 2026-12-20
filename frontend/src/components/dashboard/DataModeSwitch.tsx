import { useDataMode } from "@/hooks/useDataMode";

const OPTIONS = [
  { mode: "mock", label: "Mock data" },
  { mode: "live", label: "Live backend" },
] as const;

/** Switches the journey screens between the mock journey and the live backend. */
export function DataModeSwitch() {
  const [mode, setMode] = useDataMode();

  return (
    <div
      role="group"
      aria-label="Data source"
      className="pixel-panel flex flex-wrap items-center gap-2 px-3 py-2"
    >
      <span className="font-pixel text-xs uppercase tracking-wider text-muted-foreground">
        Data source
      </span>
      {OPTIONS.map((option) => (
        <button
          key={option.mode}
          type="button"
          aria-pressed={mode === option.mode}
          onClick={() => setMode(option.mode)}
          className={
            mode === option.mode
              ? "rounded-full border-2 border-link bg-link px-3 py-1 font-pixel text-xs text-background"
              : "rounded-full border-2 border-border px-3 py-1 font-pixel text-xs text-muted-foreground transition-colors hover:border-link hover:text-link"
          }
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

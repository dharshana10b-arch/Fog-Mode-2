import { cn } from "@/lib/utils";

/** A small pixel railway signal: red lamp dimmed, green lamp blinking "proceed". */
export function RailSignal({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("absolute flex flex-col items-center", className)}>
      <div className="flex flex-col gap-[0.35em] border-[0.25em] border-navy-deep bg-rail p-[0.35em]">
        <span className="block h-[0.9em] w-[0.9em] bg-risk-critical opacity-30" />
        <span className="animate-signal block h-[0.9em] w-[0.9em] bg-risk-safe shadow-[0_0_1.2em_0.3em_var(--risk-safe)]" />
      </div>
      <span className="block h-[6.5em] w-[0.45em] bg-rail" />
      <span className="block h-[0.5em] w-[1.6em] bg-snow" />
    </div>
  );
}

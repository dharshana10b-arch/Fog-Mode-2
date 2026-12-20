import { FlaskConical } from "lucide-react";

import { cn } from "@/lib/utils";

/** Marks anything driven by simulated or temporary mock data. */
export function SimulatedBadge({
  children = "Simulated data",
  className,
}: {
  children?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-(--chip-radius) border border-highlight/50 bg-primary/15 px-2.5 py-1 font-pixel text-xs uppercase tracking-wider text-highlight",
        className,
      )}
    >
      <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

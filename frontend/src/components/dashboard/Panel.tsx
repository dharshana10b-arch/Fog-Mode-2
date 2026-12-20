import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PanelProps {
  title: string;
  icon: LucideIcon;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A dashboard section framed like a station notice board. */
export function Panel({ title, icon: Icon, aside, className, children }: PanelProps) {
  return (
    <section className={cn("pixel-panel flex min-w-0 flex-col p-5", className)}>
      <header className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h3 className="flex min-w-0 items-center gap-2 font-pixel text-lg text-foreground">
          <Icon className="h-4 w-4 shrink-0 text-link" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-num font-bold text-2xl tabular-nums text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

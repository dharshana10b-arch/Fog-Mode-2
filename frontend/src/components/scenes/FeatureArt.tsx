import type { ReactNode } from "react";

/** Small looping illustrations for the feature panels. Purely decorative. */

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-40 overflow-hidden rounded-xl border border-border bg-linear-to-b from-powder via-lilac to-peach/70"
    >
      {children}
    </div>
  );
}

/** A prediction line whose uncertainty band breathes wider and narrower. */
export function EtaBandArt() {
  return (
    <Frame>
      <span className="animate-breathe absolute inset-x-6 top-1/2 h-20 -translate-y-1/2 bg-link/25 [clip-path:polygon(0_45%,100%_0,100%_100%,0_55%)]" />
      <span className="absolute inset-x-6 top-1/2 h-0.5 bg-link" />
      {[0, 25, 50, 75, 100].map((left) => (
        <span
          key={left}
          className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-link bg-card"
          style={{ left: `calc(1.5rem + (100% - 3rem) * ${left / 100})` }}
        />
      ))}
    </Frame>
  );
}

/** A ring that drains towards the decision deadline. */
export function DeadlineArt() {
  return (
    <Frame>
      <svg
        viewBox="0 0 120 120"
        className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 -rotate-90"
      >
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="var(--cream)"
          stroke="var(--day-snow)"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke="var(--gold)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray="289"
          strokeDashoffset="289"
          className="animate-dash"
        />
      </svg>
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-pixel text-lg text-highlight">
        act
      </span>
    </Frame>
  );
}

/** A train's lamp fading into drifting fog. */
export function FogArt() {
  return (
    <Frame>
      <span className="absolute inset-x-0 bottom-10 h-1 bg-[repeating-linear-gradient(90deg,var(--wood)_0_10px,transparent_10px_16px)]" />
      <span className="absolute bottom-11 left-8 h-6 w-14 rounded-sm border border-wood bg-gold shadow-[0_0_16px_var(--gold)]" />
      <span className="animate-fog-drift absolute inset-y-0 left-0 w-[200%] bg-[repeating-linear-gradient(90deg,transparent_0,var(--fog)_12%,transparent_25%)] opacity-90 blur-md" />
    </Frame>
  );
}

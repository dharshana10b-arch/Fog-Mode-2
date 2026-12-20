import type { CSSProperties } from "react";

interface LampGlowProps {
  /** Centre of the glow as percentages of the stage. */
  x: number;
  y: number;
  /** Diameter in em (1em = 1% of the stage width). */
  size?: number;
  delay?: number;
  tone?: "amber" | "cyan";
}

/** Soft flickering light pooled over a lamp painted into the artwork. */
export function LampGlow({ x, y, size = 12, delay = 0, tone = "amber" }: LampGlowProps) {
  const style: CSSProperties = {
    left: `${x}%`,
    top: `${y}%`,
    width: `${size}em`,
    height: `${size}em`,
    animationDelay: `${delay}s`,
    background: `radial-gradient(closest-side, color-mix(in oklab, var(--${tone}) 55%, transparent), transparent)`,
  };
  return (
    <span
      aria-hidden="true"
      className="animate-lamp pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2 mix-blend-screen"
      style={style}
    />
  );
}

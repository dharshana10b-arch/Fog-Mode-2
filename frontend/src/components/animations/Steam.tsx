import { cn } from "@/lib/utils";

const PUFFS = [0, 1, 2, 3, 4, 5, 6, 7];

/** Blocky steam puffs that rise and trail behind the chimney. Sized in em (1em = 1% of the stage). */
export function Steam({ className, scale = 1 }: { className?: string; scale?: number }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute", className)}>
      {PUFFS.map((i) => (
        <span
          key={i}
          className="animate-steam absolute left-0 top-0 block bg-snow opacity-0"
          style={{
            width: `${1.3 * scale}em`,
            height: `${1.3 * scale}em`,
            animationDelay: `${i * 0.325}s`,
            boxShadow: `${0.65 * scale}em ${-0.5 * scale}em 0 0 var(--snow), ${-0.6 * scale}em ${0.35 * scale}em 0 0 var(--winter)`,
          }}
        />
      ))}
    </div>
  );
}

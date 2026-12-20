import type { ReactNode } from "react";

interface SectionHeadingProps {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  tone?: "cyan" | "amber";
}

/** A section title on a cream plaque, so it reads clearly over the window scenery. */
export function SectionHeading({ eyebrow, title, children, tone = "cyan" }: SectionHeadingProps) {
  return (
    <div data-reveal className="pixel-panel mx-auto max-w-3xl px-6 py-8 text-center sm:px-10">
      <p
        className={`mb-3 font-pixel text-sm uppercase tracking-[0.3em] ${tone === "cyan" ? "text-link" : "text-highlight"}`}
      >
        {eyebrow}
      </p>
      <h2 className="text-balance font-pixel text-3xl leading-tight text-foreground sm:text-5xl">
        {title}
      </h2>
      {children && <p className="mt-4 text-pretty text-muted-foreground sm:text-lg">{children}</p>}
    </div>
  );
}

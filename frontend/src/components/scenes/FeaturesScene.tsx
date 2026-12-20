import { useRef, type ReactNode } from "react";

import { useReveal } from "@/animations/useReveal";

import { DeadlineArt, EtaBandArt, FogArt } from "./FeatureArt";
import { SectionHeading } from "./SectionHeading";

const FEATURES: { title: string; what: string; benefit: string; art: ReactNode }[] = [
  {
    title: "ETA uncertainty",
    what: "Every arrival estimate comes with a range, not a single hopeful number. The range narrows as fresh updates arrive.",
    benefit: "You see how sure the estimate is, so you can judge your own risk.",
    art: <EtaBandArt />,
  },
  {
    title: "Fog intelligence",
    what: "Fog and the age of the latest observation widen the range honestly instead of being ignored.",
    benefit: "In bad weather you get caution instead of false confidence.",
    art: <FogArt />,
  },
  {
    title: "Decision deadlines",
    what: "Alerts are timed around the last moment an action is still useful, not the moment a delay first appears.",
    benefit: "You are told while you can still do something about it.",
    art: <DeadlineArt />,
  },
];

/** Scene 5: intelligent journey protection, on three illustrated information panels. */
export function FeaturesScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);
  return (
    <section ref={ref} id={id} className="relative scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading eyebrow="Features" title="Intelligent journey protection" tone="amber">
        Three ideas keep a worried passenger calm: honest ranges, respect for fog, and a clear
        moment to decide.
      </SectionHeading>
      <ul className="mx-auto mt-10 grid max-w-6xl gap-6 md:grid-cols-3">
        {FEATURES.map((feature, index) => (
          <li
            key={feature.title}
            data-reveal
            className="pixel-panel flex flex-col p-4 transition-transform duration-200 hover:-translate-y-1.5"
          >
            {feature.art}
            <p className="mt-4 font-pixel text-xs uppercase tracking-[0.25em] text-highlight">
              Panel {String(index + 1).padStart(2, "0")}
            </p>
            <h3 className="mt-1 font-pixel text-2xl leading-snug text-foreground">
              {feature.title}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">{feature.what}</p>
            <p className="mt-auto border-t-2 border-dashed border-border pt-3 text-sm text-foreground [margin-block-start:1rem]">
              <span className="font-pixel text-link">For you: </span>
              {feature.benefit}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

import {
  Activity,
  BellRing,
  Database,
  Gauge,
  LifeBuoy,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import { useRef } from "react";

import { gsap, useGSAP } from "@/animations/gsap";
import { useReveal } from "@/animations/useReveal";

import { SectionHeading } from "./SectionHeading";

const STEPS: { title: string; text: string; icon: LucideIcon }[] = [
  {
    title: "Journey inputs",
    text: "Timetables, delays and fog conditions along your route.",
    icon: Database,
  },
  {
    title: "ETA uncertainty analysis",
    text: "An arrival estimate with an honest range around it.",
    icon: Activity,
  },
  {
    title: "Connection risk estimation",
    text: "How likely the connection still is, given that range.",
    icon: Gauge,
  },
  {
    title: "Adaptive alert engine",
    text: "Decides whether, and when, a message is worth sending.",
    icon: BellRing,
  },
  {
    title: "Passenger notification",
    text: "A clear state and the reason behind it.",
    icon: Smartphone,
  },
  {
    title: "Recovery alternatives",
    text: "Later services, ready if the connection is lost.",
    icon: LifeBuoy,
  },
];

/** Scene 6: the reasoning pipeline, drawn as a railway line with six stops. */
export function IntelligenceScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);

  // On wide screens a little train rides the line as the visitor scrolls past.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-line-train]",
          { left: "0%" },
          {
            left: "100%",
            ease: "none",
            scrollTrigger: {
              trigger: "[data-line]",
              start: "top 75%",
              end: "bottom 35%",
              scrub: 0.6,
            },
          },
        );
      });
    },
    { scope: ref },
  );

  return (
    <section ref={ref} id={id} className="relative scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading eyebrow="How it works" title="How our intelligence works">
        Fog Mode weighs uncertainty. It does not treat every delay as a missed connection.
      </SectionHeading>

      <div data-line className="pixel-panel relative mx-auto mt-10 max-w-6xl p-6 sm:p-8">
        {/* The line: vertical on phones, horizontal on wide screens */}
        <span
          aria-hidden="true"
          className="absolute bottom-12 left-[2.9rem] top-12 w-1 bg-[repeating-linear-gradient(180deg,var(--wood)_0_8px,transparent_8px_14px)] opacity-50 sm:left-[3.4rem] lg:inset-x-[10%] lg:bottom-auto lg:top-[3.4rem] lg:h-1 lg:w-auto lg:bg-[repeating-linear-gradient(90deg,var(--wood)_0_8px,transparent_8px_14px)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-[10%] top-[2.55rem] hidden h-0 lg:block"
        >
          <span
            data-line-train
            className="absolute -top-1 h-4 w-9 -translate-x-1/2 rounded-sm border border-wood bg-gold shadow-[0_0_14px_var(--gold)]"
          />
        </div>

        <ol className="relative grid gap-8 lg:grid-cols-6 lg:gap-4">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              data-reveal
              className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 lg:flex lg:flex-col lg:items-center lg:text-center"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-wood/50 bg-card text-link shadow-[0_0_0_5px_var(--cream)]">
                <step.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-pixel text-xs uppercase tracking-[0.25em] text-highlight">
                  Stop {index + 1}
                </p>
                <h3 className="mt-1 font-pixel text-lg leading-snug text-foreground">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div data-reveal className="mx-auto mt-8 grid max-w-4xl gap-4 md:grid-cols-2">
        <div className="pixel-panel p-6">
          <p className="font-pixel text-sm uppercase tracking-[0.25em] text-muted-foreground">
            A conventional alert
          </p>
          <p className="mt-3 font-pixel text-2xl text-foreground">“Your train is delayed.”</p>
          <p className="mt-3 text-sm text-muted-foreground">
            A fixed threshold fires the moment a delay appears — whether or not the connection is
            actually in danger, and whether or not anything can still be done.
          </p>
        </div>
        <div className="pixel-panel bg-linear-to-br from-cream to-lilac p-6 ring-2 ring-accent">
          <p className="font-pixel text-sm uppercase tracking-[0.25em] text-link">Fog Mode</p>
          <p className="mt-3 font-pixel text-2xl text-foreground">
            “You will probably still make it. Decide by 18:41.”
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            The range of likely arrivals is compared with the departure time, so a message says how
            serious it is, how sure we are, and when to act.
          </p>
        </div>
      </div>
    </section>
  );
}

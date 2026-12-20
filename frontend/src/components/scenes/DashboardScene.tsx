import { Link } from "@tanstack/react-router";
import { ArrowRight, Clock, TrainFront } from "lucide-react";
import { useRef } from "react";

import { useReveal } from "@/animations/useReveal";
import { RISK_TONE, toneStyle } from "@/components/dashboard/tones";
import { pixelButton } from "@/components/site/pixelButton";
import { SimulatedBadge } from "@/components/site/SimulatedBadge";

import { SectionHeading } from "./SectionHeading";

/** Scene 4: concise passenger-facing preview on "/"; full tools live in Tech Lab. */
export function DashboardScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);
  const tone = RISK_TONE.WARNING;

  return (
    <section ref={ref} id={id} className="relative scroll-mt-24 px-4 pb-20 pt-40 sm:px-6">
      {/* Morning mist: the bright phone screen dissolves into the window view */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-linear-to-b from-background via-background/70 to-transparent"
      />
      <div className="relative">
        <SectionHeading eyebrow="Fog Mode appears" title="One glance. The whole connection.">
          See whether your train is late, how much time you have to change trains, and backup trains
          when it gets tight.
        </SectionHeading>

        <div
          data-reveal
          style={toneStyle(tone)}
          className="pixel-panel mx-auto mt-10 max-w-3xl border-l-8 border-(color:--tone) p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SimulatedBadge>Demo data</SimulatedBadge>
            <span className="font-num text-xs font-medium tabular-nums text-muted-foreground">
              Decide before 18:41
            </span>
          </div>

          <p className="mt-4 font-pixel text-3xl text-foreground sm:text-4xl">Connection at risk</p>
          <p className="mt-2 text-base font-medium text-foreground">
            <span className="font-num font-bold tabular-nums">9</span> min late, and only{" "}
            <span className="font-num font-bold tabular-nums">3</span> min left to change trains.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-muted/50 p-4">
              <p className="flex items-center gap-2 font-num text-sm font-bold text-foreground">
                <TrainFront className="h-4 w-4 text-link" aria-hidden="true" />
                First train
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Expected arrival</p>
              <p className="font-num text-2xl font-bold tabular-nums text-foreground">18:51</p>
            </div>
            <div className="rounded-xl bg-muted/50 p-4">
              <p className="flex items-center gap-2 font-num text-sm font-bold text-foreground">
                <Clock className="h-4 w-4 text-(color:--tone)" aria-hidden="true" />
                Connecting train
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Departs</p>
              <p className="font-num text-2xl font-bold tabular-nums text-foreground">18:54</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to="/journey" className={pixelButton({ variant: "cyan", className: "min-h-11" })}>
              Check your journey
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/simulation"
              className={pixelButton({ variant: "ghost", className: "min-h-11 text-sm" })}
            >
              Open the Tech Lab
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

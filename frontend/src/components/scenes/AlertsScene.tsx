import { useRef, useState } from "react";

import { useReveal } from "@/animations/useReveal";
import { RISK_SUMMARY, RISK_TONE, toneStyle } from "@/components/dashboard/tones";
import { RISK_LEVELS, type RiskLevel } from "@/types/fogmode";

import { SectionHeading } from "./SectionHeading";

const MEANING: Record<RiskLevel, string> = {
  SAFE: "Your connection is comfortably within reach, so Fog Mode stays quiet and lets you enjoy the view.",
  WATCH:
    "A delay has appeared, but the connection still looks likely. You get one gentle heads-up, nothing more.",
  WARNING:
    "The margin is getting thin. You are told now, while there is still time to do something about it.",
  CRITICAL:
    "The connection will probably be missed. Your recovery options are shown straight away.",
  UNCERTAIN:
    "The latest information is too old or too foggy to judge. Fog Mode says so honestly instead of guessing.",
  RECOVERED: "The risk has passed. You are told that too, so you can stop worrying.",
};

/** Scene 6: the six alert states, shown as a row of calm signal lamps. */
export function AlertsScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);
  const [active, setActive] = useState<RiskLevel>("WATCH");

  return (
    <section ref={ref} id={id} className="relative scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading eyebrow="Adaptive passenger alerts" title="Six calm signals, never a flood">
        Risk moves through clear states as the journey changes, and back again when things improve.
        Choose a lamp to see what it means.
      </SectionHeading>

      <div data-reveal className="pixel-panel mx-auto mt-10 max-w-5xl p-5 sm:p-8">
        <div
          role="group"
          aria-label="Alert states"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        >
          {RISK_LEVELS.map((level) => {
            const on = level === active;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={on}
                onClick={() => setActive(level)}
                style={toneStyle(RISK_TONE[level])}
                className={
                  on
                    ? "flex flex-col items-center gap-3 rounded-2xl border-2 border-(color:--tone) bg-(color:--tone)/10 px-2 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
                    : "flex flex-col items-center gap-3 rounded-2xl border-2 border-transparent bg-muted/60 px-2 py-4 transition-colors hover:border-(color:--tone)/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
                }
              >
                <span
                  aria-hidden="true"
                  className={
                    on
                      ? "h-10 w-10 rounded-full border-4 border-card bg-(color:--tone) shadow-[0_0_0_3px_var(--tone),0_0_22px_var(--tone)]"
                      : "h-10 w-10 rounded-full border-4 border-card bg-(color:--tone)/55 shadow-[0_0_0_3px_color-mix(in_oklab,var(--tone)_45%,transparent)]"
                  }
                />
                <span className="font-pixel text-sm text-(color:--tone)">{level}</span>
              </button>
            );
          })}
        </div>

        <div
          aria-live="polite"
          style={toneStyle(RISK_TONE[active])}
          className="mt-6 rounded-2xl border-l-4 border-(color:--tone) bg-muted/60 p-5"
        >
          <p className="font-pixel text-2xl text-(color:--tone)">
            {active} · {RISK_SUMMARY[active]}
          </p>
          <p className="mt-2 text-foreground">{MEANING[active]}</p>
        </div>
      </div>
    </section>
  );
}

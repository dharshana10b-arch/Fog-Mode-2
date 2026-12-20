import { Link } from "@tanstack/react-router";
import { BarChart3 } from "lucide-react";
import { useRef } from "react";

import { useReveal } from "@/animations/useReveal";
import { pixelButton } from "@/components/site/pixelButton";

import { SectionHeading } from "./SectionHeading";

const METRICS = [
  { name: "False alert rate", meaning: "Alerts sent for connections that were never in danger." },
  { name: "Missed alert rate", meaning: "Missed connections that nobody was warned about." },
  { name: "Average alert lead time", meaning: "How early a useful warning arrives." },
  { name: "Duplicate notifications", meaning: "Repeated messages about the same situation." },
  { name: "Recovery recognition", meaning: "Telling passengers when a risk has passed." },
];

/**
 * Scene 7: Fog Mode against conventional alerting. Figures are never written into the site:
 * they are shown only as returned by the backend evaluation endpoint.
 */
export function EvaluationScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);

  return (
    <section ref={ref} id={id} className="relative scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading
        eyebrow="Technology · Evaluation and impact"
        title="Measured, not promised"
        tone="amber"
      >
        Fog Mode and conventional delay alerts are compared on the same journeys across five
        measures.
      </SectionHeading>

      <div className="mx-auto mt-10 grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div data-reveal className="pixel-panel p-5">
          <h3 className="flex items-center gap-2 font-pixel text-lg text-foreground">
            <BarChart3 className="h-4 w-4 text-link" aria-hidden="true" /> What is compared
          </h3>
          <ul className="mt-4 flex flex-col">
            {METRICS.map((metric) => (
              <li key={metric.name} className="border-t-2 border-border py-3 first:border-t-0">
                <p className="font-medium text-foreground">{metric.name}</p>
                <p className="text-sm text-muted-foreground">{metric.meaning}</p>
              </li>
            ))}
          </ul>
        </div>

        <div data-reveal className="pixel-panel flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-pixel text-lg text-foreground">How we compare alerts</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Sample comparison reports are available inside the Tech Lab. They are not a claim about
            real-world accuracy.
          </p>

          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-muted/50 p-8 text-center">
            <p className="font-pixel text-xl text-foreground">See the full comparison</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Open the Tech Lab to run and inspect alert comparison checks on sample journeys.
            </p>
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

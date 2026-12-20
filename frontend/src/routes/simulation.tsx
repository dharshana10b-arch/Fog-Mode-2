import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { BackendConsole } from "@/components/dashboard/BackendConsole";
import { DataModeSwitch } from "@/components/dashboard/DataModeSwitch";
import { EvaluationRunner } from "@/components/dashboard/EvaluationRunner";
import { FogDashboard } from "@/components/dashboard/FogDashboard";
import { SimulationControls } from "@/components/dashboard/SimulationControls";
import { Carriage } from "@/components/site/Carriage";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteNav } from "@/components/site/SiteNav";

const TITLE = "Live Simulation — Fog Mode";
const DESCRIPTION =
  "Explore the Fog Mode connection-risk dashboard on a simulated railway journey and connect the simulation backend.";

export const Route = createFileRoute("/simulation")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SimulationPage,
});

/** The operational dashboard, kept separate from the animated landing page. */
function SimulationPage() {
  return (
    <>
      <SiteNav initialTone="day" />
      <Carriage eager>
        <main className="relative px-4 pb-24 pt-28 sm:px-6">
          <div className="relative mx-auto flex max-w-6xl flex-col gap-14">
            <header className="pixel-panel p-6 sm:p-8">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-link"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to home
              </Link>
              <p className="mt-6 font-pixel text-sm uppercase tracking-[0.3em] text-link">
                Tech Lab
              </p>
              <h1 className="mt-2 font-pixel text-4xl text-foreground sm:text-6xl">Tech Lab</h1>
              <p className="mt-4 max-w-2xl text-muted-foreground sm:text-lg">
                For judges and developers. Run scenarios, evaluations and recovery searches against
                the Fog Mode backend. Prototype metrics come from 50 simulated scenarios, not
                real-world accuracy.
              </p>
            </header>

            <section aria-labelledby="monitor-heading" className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2
                  id="monitor-heading"
                  className="pixel-panel px-5 py-2 font-pixel text-2xl text-foreground"
                >
                  Journey monitor
                </h2>
                {import.meta.env.DEV && <DataModeSwitch />}
              </div>
              <SimulationControls />
              <FogDashboard />
            </section>

            <section aria-labelledby="evaluation-heading" className="flex flex-col gap-5">
              <div className="pixel-panel p-5 sm:p-6">
                <h2 id="evaluation-heading" className="font-pixel text-2xl text-foreground">
                  Simulated evaluation
                </h2>
                <p className="mb-4 mt-1 max-w-2xl text-sm text-muted-foreground">
                  Run all 50 simulated scenarios through Fog Mode, Baseline A, and Baseline B via{" "}
                  <span className="font-mono">POST /evaluation/run</span>.
                </p>
                <EvaluationRunner />
              </div>
            </section>

            <section aria-labelledby="backend-heading" className="flex flex-col gap-5">
              <div className="pixel-panel self-start px-5 py-3">
                <h2 id="backend-heading" className="font-pixel text-2xl text-foreground">
                  Simulation service
                </h2>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  Health, scenarios, simulation runs, evaluation and recovery options, straight from
                  the Fog Mode backend.
                </p>
              </div>
              <BackendConsole />
            </section>
          </div>
        </main>
        <SiteFooter />
      </Carriage>
    </>
  );
}

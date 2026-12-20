import { ArrowRight, BellRing, History } from "lucide-react";

import type { SimulationRunInfo } from "@/types/fogmode";

import { Panel } from "./Panel";
import { RISK_TONE, toneStyle } from "./tones";

function StateChip({ level }: { level: keyof typeof RISK_TONE }) {
  return (
    <span
      style={toneStyle(RISK_TONE[level])}
      className="rounded-full border border-(color:--tone) bg-(color:--tone)/15 px-2.5 py-0.5 font-pixel text-xs text-(color:--tone)"
    >
      {level}
    </span>
  );
}

/** Every alert-state change of a backend simulation run, and how the journey really ended. */
export function AlertTimeline({ run }: { run: SimulationRunInfo }) {
  return (
    <Panel
      title="Alert history"
      icon={History}
      className="lg:col-span-12"
      aside={
        <span className="text-xs text-muted-foreground">
          {run.scenarioId} · {run.category}
        </span>
      }
    >
      {run.changes.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">
          The alert state never left SAFE during this run.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {run.changes.map((change, index) => (
            <li
              key={`${change.time}-${index}`}
              className="grid gap-x-4 gap-y-1 rounded-xl bg-muted/50 p-3 sm:grid-cols-[auto_minmax(0,1fr)]"
            >
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-num font-bold text-lg tabular-nums text-foreground">
                  {change.time}
                </span>
                {change.from && <StateChip level={change.from} />}
                {change.from && (
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="to" />
                )}
                <StateChip level={change.to} />
                {change.notified && (
                  <span className="inline-flex items-center gap-1 text-xs text-highlight">
                    <BellRing className="h-3.5 w-3.5" aria-hidden="true" /> Passenger notified
                  </span>
                )}
              </p>
              <p className="min-w-0 text-sm text-muted-foreground">{change.explanation}</p>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 border-t-2 border-border pt-3 text-sm text-foreground">
        Simulated outcome:{" "}
        <strong>{run.outcome.connectionMissed ? "connection missed" : "connection made"}</strong>,
        actual arrival {run.outcome.actualArrival}.{" "}
        <span className="text-muted-foreground">
          {run.outcome.notes} The outcome is used only to score the alerts; the alert engine never
          sees it.
        </span>
      </p>
    </Panel>
  );
}

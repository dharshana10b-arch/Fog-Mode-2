import { AlertTriangle, Loader2, Play } from "lucide-react";

import { pixelButton } from "@/components/site/pixelButton";
import { useEvaluation } from "@/hooks/useBackend";
import type { EvaluationReport } from "@/types/fogmode";

const OUTCOME_TONE = {
  good: "text-risk-safe",
  bad: "text-risk-critical",
  neutral: "text-muted-foreground",
} as const;

function Report({ report }: { report: EvaluationReport }) {
  if (report.totalScenarios === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        The backend evaluated no scenarios, so there are no figures to compare.
      </p>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-sm text-foreground">
        {report.totalScenarios} simulated scenarios, scored by the backend for each approach.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-border">
              <th scope="col" className="py-2 pr-3 font-normal text-muted-foreground">
                Measure
              </th>
              {report.approaches.map((name, index) => (
                <th
                  key={name}
                  scope="col"
                  className={
                    index === 0
                      ? "px-3 py-2 font-pixel text-base text-link"
                      : "px-3 py-2 font-pixel text-base text-foreground"
                  }
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr key={row.key} className="border-b border-border align-top">
                <th scope="row" className="py-3 pr-3 font-medium text-foreground">
                  {row.label}
                  {row.definition && (
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">
                      {row.definition}
                    </span>
                  )}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={index} className="px-3 py-3">
                    <span className="block font-num font-bold text-2xl tabular-nums text-foreground">
                      {cell.value}
                    </span>
                    <span className="block text-xs text-muted-foreground">{cell.detail}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {report.notes.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-xs text-muted-foreground">
          {report.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <details className="rounded-xl bg-muted/50 p-3">
        <summary className="cursor-pointer text-sm text-foreground">
          Results for each scenario ({report.scenarios.length})
        </summary>
        <div className="mt-3 max-h-96 overflow-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-border text-muted-foreground">
                <th scope="col" className="py-2 pr-3 font-normal">
                  Scenario
                </th>
                <th scope="col" className="px-3 py-2 font-normal">
                  Connection
                </th>
                {report.approaches.map((name) => (
                  <th key={name} scope="col" className="px-3 py-2 font-normal">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.scenarios.map((scenario) => (
                <tr key={scenario.id} className="border-b border-border align-top">
                  <th scope="row" className="py-2 pr-3 font-normal text-foreground">
                    {scenario.id} — {scenario.title}
                  </th>
                  <td className="px-3 py-2 text-foreground">
                    {scenario.connectionMissed ? "Missed" : "Made"}
                  </td>
                  {scenario.outcomes.map((outcome, index) => (
                    <td key={index} className={`px-3 py-2 ${OUTCOME_TONE[outcome.tone]}`}>
                      {outcome.text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Runs the backend evaluation and shows Fog Mode against both baselines, as the backend scored them. */
export function EvaluationRunner() {
  const evaluation = useEvaluation();
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <button
        type="button"
        onClick={() => evaluation.mutate()}
        disabled={evaluation.isPending}
        className={pixelButton({ variant: "cyan", className: "self-start" })}
      >
        <Play className="h-4 w-4" aria-hidden="true" /> Run simulated evaluation
      </button>
      {evaluation.isPending ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> The backend is running
          every scenario through all three approaches…
        </p>
      ) : evaluation.error ? (
        <p role="alert" className="flex gap-2 text-sm text-risk-critical">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {evaluation.error instanceof Error ? evaluation.error.message : "The evaluation failed."}
        </p>
      ) : evaluation.data ? (
        <Report report={evaluation.data} />
      ) : (
        <p className="text-sm text-muted-foreground">No evaluation has been run yet.</p>
      )}
    </div>
  );
}

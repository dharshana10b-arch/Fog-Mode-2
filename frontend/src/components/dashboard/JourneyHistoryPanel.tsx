import { ArrowRight, History, Play, Trash2 } from "lucide-react";

import { pixelButton } from "@/components/site/pixelButton";
import {
  clearJourneyHistory,
  removeJourneyFromHistory,
  useJourneyHistory,
} from "@/services/journeyHistory";
import type { SavedJourney } from "@/types/fogmode";

import { RISK_TONE, toneStyle } from "./tones";

function formatCreated(iso: string) {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Local browser-only list of saved journeys (NOT cloud sync or secure accounts). */
export function JourneyHistoryPanel({
  activeId,
  onOpenJourney,
}: {
  activeId?: string | null;
  onOpenJourney: (item: SavedJourney) => void;
}) {
  const history = useJourneyHistory();

  if (history.length === 0) return null;

  return (
    <section className="pixel-panel flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-pixel text-2xl text-foreground">
            <History className="h-5 w-5 text-link" aria-hidden="true" />
            My journeys
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Local profile saved in this browser only — not a secure cloud account.
          </p>
        </div>
        <button
          type="button"
          onClick={clearJourneyHistory}
          className="min-h-11 rounded-full border-2 border-border px-4 text-xs text-muted-foreground transition-colors hover:border-risk-critical hover:text-risk-critical"
        >
          Clear all
        </button>
      </div>

      <ul className="flex flex-col gap-3">
        {history.map((item) => {
          const active = item.id === activeId;
          const summary = item.lastSummary;
          return (
            <li
              key={item.id}
              className={`grid gap-3 rounded-xl border-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${
                active ? "border-link bg-link/5" : "border-border bg-muted/40"
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-pixel text-lg text-foreground">{item.label}</p>
                  {active && (
                    <span className="rounded-full border border-link bg-link/15 px-2.5 py-0.5 font-pixel text-[11px] text-link">
                      Active
                    </span>
                  )}
                  {summary && (
                    <span
                      style={toneStyle(RISK_TONE[summary.risk])}
                      className="rounded-full border border-(color:--tone) bg-(color:--tone)/15 px-2.5 py-0.5 font-pixel text-[11px] text-(color:--tone)"
                    >
                      {summary.risk}
                    </span>
                  )}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 font-num text-sm tabular-nums text-foreground">
                  <span>{item.origin}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>{item.interchange}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>{item.destination}</span>
                </p>
                <p className="mt-1 font-num text-xs tabular-nums text-muted-foreground">
                  Saved {formatCreated(item.createdAt)}
                  {summary
                    ? ` · Arr ${summary.scheduledArrival} · Dep ${summary.connectingDeparture}`
                    : ""}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenJourney(item)}
                  className={pixelButton({
                    variant: "cyan",
                    className: "min-h-11 px-4 text-xs",
                  })}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Open
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${item.label}`}
                  onClick={() => removeJourneyFromHistory(item.id)}
                  className="min-h-11 min-w-11 flex items-center justify-center rounded-lg border-2 border-border p-2 text-muted-foreground transition-colors hover:border-risk-critical hover:text-risk-critical"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

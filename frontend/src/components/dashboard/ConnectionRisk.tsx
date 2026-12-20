import { ShieldAlert } from "lucide-react";

import { RISK_LEVELS, type JourneySnapshot } from "@/types/fogmode";

import { Panel } from "./Panel";
import { RISK_SUMMARY, RISK_TONE, toneStyle } from "./tones";

export function ConnectionRisk({ snapshot, tone }: { snapshot: JourneySnapshot; tone: string }) {
  return (
    <Panel title="Connection Risk" icon={ShieldAlert} className="lg:col-span-5">
      <div style={toneStyle(tone)} className="flex flex-1 flex-col">
        <div className="relative overflow-hidden rounded-2xl border-2 border-(color:--tone) bg-(color:--tone)/10 p-5">
          <span
            aria-hidden="true"
            className="animate-ping-soft absolute right-5 top-5 h-4 w-4 rounded-full bg-(color:--tone)"
          />
          <span
            aria-hidden="true"
            className="absolute right-5 top-5 h-4 w-4 rounded-full bg-(color:--tone)"
          />
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Current state</p>
          <p
            className="mt-1 font-pixel text-5xl leading-none text-(color:--tone) sm:text-6xl"
            aria-live="polite"
          >
            {snapshot.risk}
          </p>
          <p className="mt-2 text-sm text-foreground/80">{RISK_SUMMARY[snapshot.risk]}</p>
        </div>

        <p className="mt-4 font-medium text-foreground">{snapshot.headline}</p>
        <p className="mt-1 text-sm text-muted-foreground">{snapshot.explanation}</p>

        {snapshot.etaTrend !== undefined && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-xs sm:grid-cols-3">
            <div>
              <p className="uppercase tracking-wider text-muted-foreground">Heuristic risk</p>
              <p className="mt-0.5 font-num font-bold text-base tabular-nums text-foreground">
                {snapshot.missProbability === null || snapshot.missProbability === undefined
                  ? "—"
                  : `${Math.round(snapshot.missProbability * 100)}%`}
              </p>
              <p className="text-[11px] text-muted-foreground">Not calibrated ML</p>
            </div>
            <div>
              <p className="uppercase tracking-wider text-muted-foreground">ETA trend</p>
              <p className="mt-0.5 font-pixel text-base text-foreground">{snapshot.etaTrend}</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="uppercase tracking-wider text-muted-foreground">Slack / Req.</p>
              <p className="mt-0.5 font-num font-bold text-sm tabular-nums text-foreground">
                {snapshot.expectedSlackMinutes === null ||
                snapshot.expectedSlackMinutes === undefined
                  ? "—"
                  : `${Math.round(snapshot.expectedSlackMinutes * 10) / 10}m`}
                {snapshot.requiredMarginMinutes !== undefined
                  ? ` / ${Math.round(snapshot.requiredMarginMinutes * 10) / 10}m`
                  : ""}
              </p>
            </div>
          </div>
        )}

        {/* All six states, with the current one lit */}
        <ul className="mt-auto grid grid-cols-3 gap-1.5 pt-5" aria-label="All risk states">
          {RISK_LEVELS.map((level) => {
            const active = level === snapshot.risk;
            return (
              <li
                key={level}
                style={toneStyle(RISK_TONE[level])}
                className={
                  active
                    ? "border border-(color:--tone) bg-(color:--tone)/20 rounded-lg px-2 py-1.5 text-center font-pixel text-xs text-(color:--tone)"
                    : "border border-border rounded-lg px-2 py-1.5 text-center font-pixel text-xs text-muted-foreground/70"
                }
              >
                {level}
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}

import { Info, Timer } from "lucide-react";
import { useEffect, useState } from "react";

import type { JourneySnapshot } from "@/types/fogmode";

import { Panel } from "./Panel";
import { toneStyle } from "./tones";

/** Counts down from a number of minutes; restarts whenever `resetKey` changes. */
function useCountdown(minutes: number, resetKey: string) {
  const [seconds, setSeconds] = useState(Math.max(0, minutes * 60));
  useEffect(() => {
    setSeconds(Math.max(0, minutes * 60));
    const timer = setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [minutes, resetKey]);
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function DecisionDeadline({ snapshot, tone }: { snapshot: JourneySnapshot; tone: string }) {
  const { deadline, journey } = snapshot;
  const countdown = useCountdown(deadline.minutesToDeparture, snapshot.time ?? snapshot.risk);
  const passed = deadline.minutesToDeadline < 0;
  const urgent = !passed && deadline.minutesToDeadline <= 5;

  return (
    <Panel title="Decision Deadline" icon={Timer} className="lg:col-span-5">
      <div style={toneStyle(tone)} className="flex flex-1 flex-col">
        <div className="grid grid-cols-2 gap-4">
          <div className="min-w-0 rounded-2xl border-2 border-(color:--tone) bg-(color:--tone)/10 p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Latest useful action
            </p>
            <p className="mt-1 font-num font-bold text-4xl tabular-nums text-(color:--tone)">
              {deadline.latestActionTime}
            </p>
            <p className="mt-1 text-xs text-foreground/80">
              {passed
                ? `Passed ${-deadline.minutesToDeadline} min ago`
                : `${urgent ? "Act now — " : ""}in ${deadline.minutesToDeadline} min`}
            </p>
          </div>
          <div className="min-w-0 rounded-2xl border-2 border-border bg-muted/50 p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Connection departs in
            </p>
            <p
              className="mt-1 font-num font-bold text-4xl tabular-nums text-foreground"
              role="timer"
            >
              {countdown}
            </p>
            <p className="mt-1 text-xs text-foreground/80">
              {journey.connectingTrain} · {journey.connectingDeparture}
            </p>
          </div>
        </div>

        <div className="mt-4 flex gap-3 rounded-xl bg-muted/60 p-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-link" aria-hidden="true" />
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Why you got this message
            </p>
            <p className="mt-1 text-sm text-foreground">{deadline.reason}</p>
          </div>
        </div>
      </div>
    </Panel>
  );
}

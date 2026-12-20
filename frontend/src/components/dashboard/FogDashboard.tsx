import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { FogMark } from "@/components/site/FogMark";
import { SimulatedBadge } from "@/components/site/SimulatedBadge";
import { useJourneyFeed } from "@/hooks/useJourneyFeed";
import { updateJourneyHistorySummary } from "@/services/journeyHistory";
import { useLiveSession } from "@/services/liveSession";
import { RISK_LEVELS, type RiskLevel } from "@/types/fogmode";

import { AlertTimeline } from "./AlertTimeline";
import { ConnectionRisk } from "./ConnectionRisk";
import { DecisionDeadline } from "./DecisionDeadline";
import { EtaMonitoring } from "./EtaMonitoring";
import { FogIntelligence } from "./FogIntelligence";
import { JourneyOverview } from "./JourneyOverview";
import { RecoveryOptions } from "./RecoveryOptions";
import { RISK_TONE, toneStyle } from "./tones";

function StateMessage({
  icon: Icon,
  title,
  children,
  spin,
}: {
  icon: typeof Inbox;
  title: string;
  children: string;
  spin?: boolean;
}) {
  return (
    <div className="pixel-panel flex min-h-72 flex-col items-center justify-center gap-3 p-10 text-center">
      <Icon className={spin ? "h-8 w-8 animate-spin text-link" : "h-8 w-8 text-link"} />
      <p className="font-pixel text-xl text-foreground">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/** The Fog Mode monitoring dashboard: journey, risk, ETA, fog, deadline, alerts and recovery. */
export function FogDashboard() {
  const feed = useJourneyFeed();
  const { journeyMeta, activeHistoryId } = useLiveSession();
  const [risk, setRisk] = useState<RiskLevel>("WATCH");
  const [stepIndex, setStepIndex] = useState<number | null>(null);

  // Reset timeline selection when a different scenario/run loads.
  const runKey = feed.data?.run?.scenarioId ?? feed.data?.source ?? "";
  useEffect(() => {
    setStepIndex(null);
  }, [runKey, feed.data?.snapshots.length]);

  const snapshots = feed.data?.snapshots ?? [];
  const resolvedIndex =
    stepIndex !== null && stepIndex >= 0 && stepIndex < snapshots.length
      ? stepIndex
      : Math.max(
          0,
          snapshots.findIndex((item) => item.risk === risk),
        );
  const snapshot = snapshots[resolvedIndex] ?? snapshots[0];

  // Persist the latest observed run summary into local journey history when active.
  useEffect(() => {
    if (
      !activeHistoryId ||
      feed.data?.source !== "backend" ||
      !feed.data.run ||
      snapshots.length === 0
    ) {
      return;
    }
    const last = snapshots[snapshots.length - 1];
    if (!last) return;
    updateJourneyHistorySummary(activeHistoryId, {
      risk: last.risk,
      connectionMissed: feed.data.run.outcome.connectionMissed,
      actualArrival: feed.data.run.outcome.actualArrival,
      scheduledArrival: last.journey.scheduledArrival,
      connectingDeparture: last.journey.connectingDeparture,
      incomingTrain: last.journey.inboundTrain,
      connectingTrain: last.journey.connectingTrain,
      headline: last.headline,
      simulatedTime: last.time ?? "",
    });
  }, [activeHistoryId, feed.data, snapshots]);

  if (feed.isPending) {
    return (
      <StateMessage icon={Loader2} title="Loading the journey" spin>
        Fetching the latest simulated journey state.
      </StateMessage>
    );
  }
  if (feed.isError) {
    return (
      <StateMessage icon={AlertTriangle} title="The journey could not be loaded">
        {feed.error instanceof Error ? feed.error.message : "Please try again in a moment."}
      </StateMessage>
    );
  }
  if (!snapshot) {
    return (
      <StateMessage icon={Inbox} title="No journey to show yet">
        Add a journey or run a simulation to monitor your connection here.
      </StateMessage>
    );
  }

  const tone = RISK_TONE[snapshot.risk];
  const available = new Set(snapshots.map((item) => item.risk));
  const isLiveTimeline = feed.data.source === "backend" && snapshots.length > 1;
  const routeBadge =
    journeyMeta && (journeyMeta.origin || journeyMeta.destination)
      ? `${journeyMeta.origin || "?"} → ${journeyMeta.interchange || "?"} → ${journeyMeta.destination || "?"}`
      : snapshot.journey.origin && snapshot.journey.destination
        ? `${snapshot.journey.origin} → ${snapshot.journey.destination}`
        : snapshot.journey.route
          ? `Route ${snapshot.journey.route}`
          : "";

  return (
    <div className="flex flex-col gap-4">
      {/* App bar */}
      <div className="pixel-panel grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 font-pixel text-xl text-foreground">
            <FogMark className="h-7 w-7" />
            Fog Mode
          </span>
          <span className="min-w-0 truncate text-sm text-muted-foreground">{routeBadge}</span>
          {snapshot.time && (
            <span className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 font-num text-xs font-medium tabular-nums text-foreground">
              Sim {snapshot.time}
            </span>
          )}
          <SimulatedBadge>
            {feed.data.source === "mock" ? "Temporary mock data" : "Simulated data"}
          </SimulatedBadge>
        </div>
        <div
          role="group"
          aria-label="Jump to a connection-risk state"
          className="flex flex-wrap items-center gap-1.5"
        >
          {RISK_LEVELS.filter((level) => available.has(level)).map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={level === snapshot.risk}
              onClick={() => {
                setRisk(level);
                const idx = snapshots.findIndex((item) => item.risk === level);
                setStepIndex(idx >= 0 ? idx : null);
              }}
              style={toneStyle(RISK_TONE[level])}
              className={
                level === snapshot.risk
                  ? "border-2 border-(color:--tone) bg-(color:--tone) rounded-full px-3 py-1 font-pixel text-xs text-tone-foreground"
                  : "border-2 border-(color:--tone)/40 rounded-full px-3 py-1 font-pixel text-xs text-(color:--tone) transition-colors hover:bg-(color:--tone)/15"
              }
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {/* Step-through timeline scrubber for live simulated runs */}
      {isLiveTimeline && (
        <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={resolvedIndex <= 0}
              onClick={() => setStepIndex(Math.max(0, resolvedIndex - 1))}
              aria-label="Previous simulated update"
              className="inline-flex items-center gap-1 rounded-full border-2 border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-link hover:text-link disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Prev
            </button>
            <button
              type="button"
              disabled={resolvedIndex >= snapshots.length - 1}
              onClick={() => setStepIndex(Math.min(snapshots.length - 1, resolvedIndex + 1))}
              aria-label="Next simulated update"
              className="inline-flex items-center gap-1 rounded-full border-2 border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-link hover:text-link disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="font-num text-xs text-muted-foreground tabular-nums">
            Update {resolvedIndex + 1} of {snapshots.length}
            {snapshot.time ? ` · ${snapshot.time}` : ""}
            {feed.data.run ? ` · ${feed.data.run.scenarioId}` : ""}
          </p>
          <input
            type="range"
            min={0}
            max={snapshots.length - 1}
            value={resolvedIndex}
            onChange={(event) => setStepIndex(Number(event.target.value))}
            aria-label="Select simulated update step"
            className="w-full accent-[var(--link)] sm:w-56"
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <JourneyOverview snapshot={snapshot} tone={tone} journeyMeta={journeyMeta} />
        <ConnectionRisk snapshot={snapshot} tone={tone} />
        <EtaMonitoring snapshot={snapshot} tone={tone} />
        <FogIntelligence snapshot={snapshot} />
        <DecisionDeadline snapshot={snapshot} tone={tone} />
        <RecoveryOptions snapshot={snapshot} />
        {feed.data.run && <AlertTimeline run={feed.data.run} />}
      </div>

      {feed.data.source === "mock" && (
        <p className="mx-auto max-w-3xl rounded-2xl bg-card/90 px-4 py-2 text-center text-xs text-muted-foreground">
          Every station, train, time and status above is temporary mock data for visual development.
          It is not real railway information and does not come from the Fog Mode backend yet.
        </p>
      )}
    </div>
  );
}

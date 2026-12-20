import { Clock, Compass, Loader2, LogOut, PlusCircle, TrainFront, UserRound } from "lucide-react";
import { useEffect, useState } from "react";

import { AddJourneyForm } from "@/components/dashboard/AddJourneyForm";
import { AlertTimeline } from "@/components/dashboard/AlertTimeline";
import { ConnectionRisk } from "@/components/dashboard/ConnectionRisk";
import { DecisionDeadline } from "@/components/dashboard/DecisionDeadline";
import { EtaMonitoring } from "@/components/dashboard/EtaMonitoring";
import { FogIntelligence } from "@/components/dashboard/FogIntelligence";
import { JourneyHistoryPanel } from "@/components/dashboard/JourneyHistoryPanel";
import { NetworkRecoverySection } from "@/components/dashboard/NetworkRecoverySection";
import { RecoveryOptions } from "@/components/dashboard/RecoveryOptions";
import { RISK_TONE, toneStyle } from "@/components/dashboard/tones";
import { pixelButton } from "@/components/site/pixelButton";
import { SimulatedBadge } from "@/components/site/SimulatedBadge";
import { useJourneyFeed } from "@/hooks/useJourneyFeed";
import { cognitoSignOut, restoreCognitoSession, useAuthState } from "@/services/cognitoAuth";
import { buildCustomJourneySnapshot, type CustomJourneyInput } from "@/services/connectionEstimate";
import {
  setLocalDisplayName,
  syncJourneysFromRemote,
  useLocalDisplayName,
} from "@/services/journeyHistory";
import { setStations } from "@/services/liveSession";
import { MOCK_SNAPSHOTS } from "@/services/mock/mockJourney";
import {
  RISK_LEVELS,
  type JourneySnapshot,
  type RiskLevel,
  type SavedJourney,
  type SimulationRunInfo,
} from "@/types/fogmode";

import { AuthGate } from "./AuthGate";
import { NEEDS_ACTION, VERDICT } from "./messages";

const DEMO_CHIPS: { label: string; risk: RiskLevel }[] = [
  { label: "On time", risk: "SAFE" },
  { label: "Delayed", risk: "WARNING" },
  { label: "Critical", risk: "CRITICAL" },
  { label: "Not sure", risk: "UNCERTAIN" },
];

function Time({ label, value, strong }: { label: string; value: string | null; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`font-num tabular-nums ${strong ? "text-2xl font-bold text-foreground" : "text-xl font-medium text-foreground/80"}`}
      >
        {value ?? "Not available"}
      </p>
    </div>
  );
}

function delayMinutesOf(s: JourneySnapshot): number | null {
  const last = s.eta.points.at(-1);
  if (!last) return null;
  return Math.round(last.delayMinutes);
}

function timeToChangeOf(s: JourneySnapshot): number {
  const delay = delayMinutesOf(s);
  if (delay === null) return Math.round(s.eta.bufferMinutes);
  return Math.round(s.eta.bufferMinutes - delay);
}

function summarySentence(s: JourneySnapshot): string {
  const delay = delayMinutesOf(s);
  const left = timeToChangeOf(s);
  if (delay === null) {
    return `Latest arrival time is not available; ${Math.round(s.eta.bufferMinutes)} min scheduled to change.`;
  }
  if (delay <= 0) {
    return `Running on time, with ${left} min to change trains.`;
  }
  if (left <= 0) {
    return `${delay} min late — your first train arrives after your connecting train departs.`;
  }
  if (left < 20) {
    return `${delay} min late, and only ${left} min left to change.`;
  }
  return `${delay} min late, but you still have ${left} min to change.`;
}

function whyBullets(s: JourneySnapshot): string[] {
  const out: string[] = [];
  const delay = delayMinutesOf(s);
  const left = timeToChangeOf(s);

  if (delay !== null && delay >= 15) {
    out.push(`Your first train is about ${delay} min late`);
  } else if (delay !== null && delay > 0) {
    out.push(`Your first train is running ${delay} min behind schedule`);
  }
  if (left <= 0) {
    out.push("Expected arrival is after your connecting train leaves");
  } else if (left < 20) {
    out.push(`Only ${left} min left to change trains`);
  }
  if (s.fog.intensity > 0.15) {
    out.push(`Fog on the route: ${s.fog.condition}`);
  }
  if (s.eta.stale || (s.eta.freshnessSeconds ?? 0) > 300) {
    out.push("The latest train update is old");
  }
  if (s.eta.freshnessSeconds === null) {
    out.push("No recent train update is available yet");
  }
  if (out.length === 0) {
    out.push(`On time with ${left} min to change trains`);
  }
  return out;
}

function JourneyDisplay({
  snapshot,
  snapshots,
  selectedRisk,
  onSelectRisk,
  runInfo,
  estimateLabel,
  onBack,
  isDemo,
}: {
  snapshot: JourneySnapshot;
  snapshots: JourneySnapshot[];
  selectedRisk: RiskLevel | null;
  onSelectRisk?: (risk: RiskLevel) => void;
  runInfo?: SimulationRunInfo;
  estimateLabel?: string;
  onBack: () => void;
  isDemo: boolean;
}) {
  const verdict = VERDICT[snapshot.risk];
  const tone = RISK_TONE[snapshot.risk];
  const needsAction = NEEDS_ACTION.includes(snapshot.risk);
  const available = new Set(snapshots.map((x) => x.risk));
  const j = snapshot.journey;
  const delay = delayMinutesOf(snapshot);
  const timeLeft = timeToChangeOf(snapshot);
  const missedOrSevere = (delay !== null && delay >= 720) || timeLeft <= 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SimulatedBadge>Demo data</SimulatedBadge>
          {estimateLabel && (
            <span className="rounded-full border border-border bg-card/80 px-3 py-1 text-xs text-muted-foreground">
              {estimateLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-11 rounded-full border-2 border-border bg-card/80 px-4 text-sm text-foreground hover:border-link hover:text-link"
        >
          Change journey
        </button>
      </div>

      {isDemo && onSelectRisk && (
        <div
          role="group"
          aria-label="Try a situation"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="mr-1 text-xs text-muted-foreground">Try:</span>
          {DEMO_CHIPS.filter((c) => available.has(c.risk)).map((c) => {
            const active = c.risk === (selectedRisk ?? snapshot.risk);
            return (
              <button
                key={c.label}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectRisk(c.risk)}
                style={toneStyle(RISK_TONE[c.risk])}
                className={
                  active
                    ? "min-h-11 rounded-full border-2 border-(color:--tone) bg-(color:--tone) px-4 font-pixel text-sm text-tone-foreground"
                    : "min-h-11 rounded-full border-2 border-(color:--tone)/50 bg-card/80 px-4 font-pixel text-sm text-foreground hover:bg-(color:--tone)/15"
                }
              >
                {c.label}
              </button>
            );
          })}
        </div>
      )}

      <section
        aria-live="polite"
        style={toneStyle(tone)}
        className="pixel-panel border-l-8 border-(color:--tone) p-6 sm:p-8"
      >
        <p className="font-pixel text-3xl text-foreground sm:text-5xl">{verdict.title}</p>
        <p className="mt-3 max-w-2xl text-lg font-medium text-foreground">
          {summarySentence(snapshot)}
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-xl bg-muted/40 p-3">
            <Clock className="h-5 w-5 shrink-0 text-(color:--tone)" aria-hidden="true" />
            <div>
              <p className="text-xs text-muted-foreground">Delay</p>
              <p className="font-num text-xl font-bold tabular-nums text-foreground">
                {delay === null ? "Unknown" : delay <= 0 ? "On time" : `${delay} min late`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-muted/40 p-3">
            <TrainFront className="h-5 w-5 shrink-0 text-(color:--tone)" aria-hidden="true" />
            <div>
              <p className="text-xs text-muted-foreground">Time to change trains</p>
              <p className="font-num text-xl font-bold tabular-nums text-foreground">
                {timeLeft <= 0 ? "0 min" : `${timeLeft} min`}
              </p>
            </div>
          </div>
        </div>
        {needsAction && (
          <p className="mt-4 text-sm text-foreground">
            Decide before{" "}
            <span className="font-num font-bold tabular-nums">
              {snapshot.deadline.latestActionTime}
            </span>
          </p>
        )}
        <p className="mt-2 text-sm text-muted-foreground">{verdict.action}</p>
      </section>

      <section aria-labelledby="trains-h" className="pixel-panel p-5 sm:p-6">
        <h2 id="trains-h" className="mb-4 font-pixel text-2xl text-foreground">
          Your journey
        </h2>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <p className="flex items-center gap-2 font-num text-lg font-bold tabular-nums text-foreground">
              <TrainFront className="h-5 w-5 text-link" aria-hidden="true" /> {j.inboundTrain}
            </p>
            <p className="text-sm text-muted-foreground">
              {j.origin ?? "Start"} to {j.connectingStation ?? "your change station"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Time label="Scheduled arrival" value={j.scheduledArrival} />
              <Time label="Expected arrival" value={j.estimatedArrival} strong />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <p className="flex items-center gap-2 font-num text-lg font-bold tabular-nums text-foreground">
              <TrainFront className="h-5 w-5 text-link" aria-hidden="true" /> {j.connectingTrain}
            </p>
            <p className="text-sm text-muted-foreground">
              {j.connectingStation ?? "Change station"} to {j.destination ?? "your destination"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Time label="Departs" value={j.connectingDeparture} strong />
              <Time label="Time to change trains" value={`${Math.max(0, timeLeft)} min`} />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="why-h" className="pixel-panel p-5 sm:p-6">
        <h2 id="why-h" className="mb-3 font-pixel text-2xl text-foreground">
          Why you&apos;re seeing this
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-foreground">
          {whyBullets(snapshot).map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </section>

      {isDemo ? (
        <RecoveryOptions snapshot={snapshot} passenger missedOrSevere={missedOrSevere} />
      ) : (
        <NetworkRecoverySection
          fromStation={j.connectingStation}
          toStation={j.destination}
          earliestDeparture={
            missedOrSevere ? (j.estimatedArrival ?? j.scheduledArrival) : j.connectingDeparture
          }
          plannedArrival={j.connectingArrival ?? null}
          excludeTrainNumber={j.connectingTrainNumber ?? null}
          missedOrSevere={missedOrSevere}
          {...(snapshot.recovery.length > 0 || snapshot.recoveryQuery
            ? {
                fallback: (
                  <RecoveryOptions snapshot={snapshot} passenger missedOrSevere={missedOrSevere} />
                ),
              }
            : {})}
        />
      )}

      <details className="pixel-panel p-4">
        <summary className="min-h-11 flex items-center cursor-pointer font-pixel text-lg text-foreground">
          Technical details
        </summary>
        <p className="mt-2 text-xs text-muted-foreground">
          Prototype metrics from 50 simulated scenarios, not real-world accuracy.
        </p>
        <div className="mt-4 grid gap-4 lg:grid-cols-12">
          <ConnectionRisk snapshot={snapshot} tone={tone} />
          <EtaMonitoring snapshot={snapshot} tone={tone} />
          <FogIntelligence snapshot={snapshot} />
          <DecisionDeadline snapshot={snapshot} tone={tone} />
          {runInfo && <AlertTimeline run={runInfo} />}
        </div>
      </details>
    </div>
  );
}

/** Mounted ONLY after the passenger clicks "Try a demo journey" — zero calls on welcome screen. */
function DemoJourneyView({ onBack }: { onBack: () => void }) {
  const feed = useJourneyFeed();
  const [risk, setRisk] = useState<RiskLevel | null>(null);

  if (feed.isPending) {
    return (
      <div className="pixel-panel flex min-h-64 flex-col items-center justify-center gap-3 p-10 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-link" aria-hidden="true" />
        <p className="font-pixel text-xl text-foreground">Checking your journey</p>
        <p className="max-w-md text-sm text-muted-foreground">Getting the latest update.</p>
      </div>
    );
  }

  // Never show raw errors, CORS text, or backend URLs to passengers — fall back silently to built-in demo data.
  let snapshots = MOCK_SNAPSHOTS;
  let runInfo: SimulationRunInfo | undefined;
  if (!feed.isError && feed.data.snapshots.length > 0) {
    snapshots = feed.data.snapshots;
    runInfo = feed.data.run;
  } else if (feed.isError) {
    console.error("Demo journey request failed; using built-in sample data.", feed.error);
  }

  const snapshot = snapshots.find((x) => x.risk === (risk ?? snapshots[0]?.risk)) ?? snapshots[0]!;
  return (
    <JourneyDisplay
      snapshot={snapshot}
      snapshots={snapshots}
      selectedRisk={risk}
      onSelectRisk={setRisk}
      {...(runInfo ? { runInfo } : {})}
      onBack={onBack}
      isDemo
    />
  );
}

function LocalProfileStrip() {
  const name = useLocalDisplayName();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  if (editing) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setLocalDisplayName(draft);
          setEditing(false);
        }}
        className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 p-3"
      >
        <input
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Your display name"
          aria-label="Display name"
          className="min-h-11 flex-1 rounded-lg border-2 border-input bg-background px-3 text-sm text-foreground"
        />
        <button
          type="submit"
          className={pixelButton({ variant: "cyan", className: "min-h-11 px-4 text-xs" })}
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="min-h-11 rounded-lg border-2 border-border px-3 text-xs text-muted-foreground"
        >
          Cancel
        </button>
        <p className="w-full text-xs text-muted-foreground">
          Local profile only — stored in this browser, not a real account.
        </p>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <UserRound className="h-3.5 w-3.5 text-link" aria-hidden="true" />
        {name ? `Signed in locally as ${name}` : "Continuing as guest (local profile)"}
      </span>
      <button
        type="button"
        onClick={() => {
          setDraft(name);
          setEditing(true);
        }}
        className="min-h-11 px-2 text-link underline"
      >
        {name ? "Change name" : "Set display name"}
      </button>
    </div>
  );
}

type PassengerScreen = "welcome" | "add" | "demo" | "custom";

/** Passenger screen: starts on welcome with NO network call until a journey is chosen. */
export function PassengerView() {
  const auth = useAuthState();
  const [screen, setScreen] = useState<PassengerScreen>("welcome");
  const [customSnapshot, setCustomSnapshot] = useState<JourneySnapshot | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.configured) return;
    void restoreCognitoSession().then(() => {
      void syncJourneysFromRemote();
    });
  }, [auth.configured]);

  useEffect(() => {
    if (auth.email) {
      void syncJourneysFromRemote();
    }
  }, [auth.email]);

  const openSavedJourney = (item: SavedJourney) => {
    if (item.custom) {
      const input: CustomJourneyInput = {
        label: item.label,
        origin: item.origin,
        interchange: item.interchange,
        destination: item.destination,
        ...item.custom,
      };
      setStations({ current: input.interchange, destination: input.destination });
      setCustomSnapshot(buildCustomJourneySnapshot(input));
      setActiveId(item.id);
      setScreen("custom");
      return;
    }
    setActiveId(item.id);
    setScreen("demo");
  };

  if (screen === "add") {
    return (
      <AddJourneyForm
        onCancel={() => setScreen("welcome")}
        onCreated={(saved, input) => {
          setStations({ current: input.interchange, destination: input.destination });
          setCustomSnapshot(buildCustomJourneySnapshot(input));
          setActiveId(saved.id);
          setScreen("custom");
        }}
      />
    );
  }

  if (screen === "demo") {
    return <DemoJourneyView onBack={() => setScreen("welcome")} />;
  }

  if (screen === "custom" && customSnapshot) {
    return (
      <JourneyDisplay
        snapshot={customSnapshot}
        snapshots={[customSnapshot]}
        selectedRisk={customSnapshot.risk}
        estimateLabel="Estimate from your entered times"
        onBack={() => setScreen("welcome")}
        isDemo={false}
      />
    );
  }

  if (auth.configured && !auth.email) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2">
          <SimulatedBadge>Demo data</SimulatedBadge>
        </div>
        <AuthGate
          onAuthenticated={() => {
            void syncJourneysFromRemote();
            setScreen("welcome");
          }}
          onTryDemo={() => setScreen("demo")}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <SimulatedBadge>Demo data</SimulatedBadge>
        {auth.configured && auth.email && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="max-w-48 truncate font-medium text-foreground">{auth.email}</span>
            <button
              type="button"
              onClick={() => {
                cognitoSignOut();
                setScreen("welcome");
              }}
              className="inline-flex min-h-11 items-center gap-1 rounded-full border-2 border-border px-3 text-xs text-foreground hover:border-link hover:text-link"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        )}
      </div>

      <section className="pixel-panel flex flex-col items-center gap-5 p-8 text-center sm:p-10">
        <Compass className="h-10 w-10 text-link" aria-hidden="true" />
        <h2 className="font-pixel text-3xl text-foreground sm:text-4xl">
          Enter your journey to check your connection
        </h2>
        <p className="max-w-xl text-base text-muted-foreground">
          Add your train times for an instant check, or explore a sample winter trip to see how
          connection protection works.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setScreen("add")}
            className={pixelButton({ variant: "cyan", className: "min-h-11" })}
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Add my journey
          </button>
          <button
            type="button"
            onClick={() => setScreen("demo")}
            className={pixelButton({ className: "min-h-11" })}
          >
            <TrainFront className="h-4 w-4" aria-hidden="true" />
            Try a demo journey
          </button>
        </div>
        <div className="w-full border-t border-border pt-3 text-left">
          <LocalProfileStrip />
        </div>
      </section>

      <JourneyHistoryPanel activeId={activeId} onOpenJourney={openSavedJourney} />
    </div>
  );
}

export { RISK_LEVELS };

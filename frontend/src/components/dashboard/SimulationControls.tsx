import { Play, SlidersHorizontal } from "lucide-react";
import { useState, type FormEvent } from "react";

import { pixelButton } from "@/components/site/pixelButton";
import { useScenarios } from "@/hooks/useBackend";
import { useDataMode } from "@/hooks/useDataMode";
import { useJourneyFeed } from "@/hooks/useJourneyFeed";
import { useApiBaseUrl } from "@/services/config";
import { setSimulationSettings, useLiveSession } from "@/services/liveSession";
import { FOG_SEVERITIES, type FogSeverity, type SimulationSettings } from "@/types/fogmode";

import { ConnectionStatus } from "./ConnectionStatus";

const FIELD =
  "rounded-lg border-2 border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-link";
const LABEL = "flex min-w-0 flex-col gap-1 text-xs text-muted-foreground";

/** The optional number fields: form name, request meaning, and the backend's own limits. */
const NUMBERS = [
  { name: "updateIntervalMinutes", label: "Update interval (min)", min: 1, max: 120, whole: true },
  { name: "seed", label: "Random seed", min: undefined, max: undefined, whole: true },
  { name: "minTransferMinutes", label: "Shortest transfer (min)", min: 0, max: undefined },
  { name: "maxTransferMinutes", label: "Longest transfer (min)", min: 0, max: undefined },
  { name: "safetyBufferMinutes", label: "Safety buffer (min)", min: 0, max: undefined },
  { name: "passengerActionMinutes", label: "Time to act (min)", min: 0, max: undefined },
] as const;

type NumberName = (typeof NUMBERS)[number]["name"];

/**
 * Journey configuration for the live backend: pick one of its scenarios, optionally override
 * the fog and transfer settings, and run it. Shown only when the data source is the backend.
 */
export function SimulationControls() {
  const [mode] = useDataMode();
  const live = mode === "live";
  const scenarios = useScenarios(live);
  const feed = useJourneyFeed();
  const { settings } = useLiveSession();
  const hasAddress = useApiBaseUrl() !== "";

  const [scenarioId, setScenarioId] = useState(settings?.scenarioId ?? "");
  const [fog, setFog] = useState<FogSeverity | "">(settings?.fogOverride ?? "");
  const [numbers, setNumbers] = useState<Record<NumberName, string>>({
    updateIntervalMinutes: "",
    seed: "",
    minTransferMinutes: "",
    maxTransferMinutes: "",
    safetyBufferMinutes: "",
    passengerActionMinutes: "",
  });
  const [problem, setProblem] = useState("");

  if (!live) return null;

  const list = scenarios.data ?? [];
  // Until a scenario is picked, the first one in the backend's list is the one on screen.
  const chosenId = scenarioId || feed.data?.run?.scenarioId || list[0]?.id || "";
  const chosen = list.find((item) => item.id === chosenId);

  const run = (event: FormEvent) => {
    event.preventDefault();
    const parsed = {} as Record<NumberName, number | null>;
    for (const field of NUMBERS) {
      const text = numbers[field.name].trim();
      const value = text === "" ? null : Number(text);
      const invalid =
        value !== null &&
        (!Number.isFinite(value) ||
          ("whole" in field && !Number.isInteger(value)) ||
          (field.min !== undefined && value < field.min) ||
          (field.max !== undefined && value > field.max));
      if (invalid) {
        setProblem(`${field.label} is outside what the backend accepts.`);
        return;
      }
      parsed[field.name] = value;
    }
    const { minTransferMinutes: shortest, maxTransferMinutes: longest } = parsed;
    if (shortest !== null && longest !== null && longest < shortest) {
      setProblem("The longest transfer cannot be shorter than the shortest transfer.");
      return;
    }
    if (!chosenId) {
      setProblem("Choose a scenario first.");
      return;
    }
    setProblem("");
    const next: SimulationSettings = {
      scenarioId: chosenId,
      fogOverride: fog === "" ? null : fog,
      ...parsed,
    };
    // New settings change the query key, which runs the simulation by itself. With the same
    // settings as last time nothing would happen, so ask again explicitly.
    const unchanged = JSON.stringify(next) === JSON.stringify(settings);
    setSimulationSettings(next);
    if (unchanged) void feed.refetch();
  };

  return (
    <form onSubmit={run} className="pixel-panel flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-pixel text-lg text-foreground">
          <SlidersHorizontal className="h-4 w-4 text-link" aria-hidden="true" />
          Journey configuration
        </h3>
        {import.meta.env.DEV && <ConnectionStatus />}
      </div>

      {!hasAddress ? (
        <p className="text-sm text-muted-foreground">
          No backend address is set yet. Add it below, under Simulation service.
        </p>
      ) : scenarios.isError ? (
        <p role="alert" className="text-sm text-risk-critical">
          {scenarios.error instanceof Error
            ? scenarios.error.message
            : "The scenario list could not be loaded."}
        </p>
      ) : scenarios.isPending ? (
        <p className="text-sm text-muted-foreground">Loading the backend's scenarios…</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          The backend answered, but it lists no scenarios to run.
        </p>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <label className={LABEL}>
              Scenario ({list.length} on the backend)
              <select
                value={chosenId}
                onChange={(event) => setScenarioId(event.target.value)}
                className={FIELD}
              >
                {list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id} — {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label className={LABEL}>
              Fog
              <select
                value={fog}
                onChange={(event) => setFog(event.target.value as FogSeverity | "")}
                className={FIELD}
              >
                <option value="">As defined in the scenario</option>
                {FOG_SEVERITIES.map((level) => (
                  <option key={level} value={level}>
                    Override: {level}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {chosen && (
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground">{chosen.description}</span> Route {chosen.route} ·{" "}
              {chosen.inboundTrain} → {chosen.connectingTrain} · {chosen.category} · ETA pattern{" "}
              {chosen.pattern}
            </p>
          )}

          <details className="rounded-xl bg-muted/50 p-3">
            <summary className="cursor-pointer text-sm text-foreground">
              Optional overrides (empty keeps the scenario's own value)
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              {NUMBERS.map((field) => (
                <label key={field.name} className={LABEL}>
                  {field.label}
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={field.min}
                    max={field.max}
                    value={numbers[field.name]}
                    onChange={(event) =>
                      setNumbers((current) => ({ ...current, [field.name]: event.target.value }))
                    }
                    className={FIELD}
                  />
                </label>
              ))}
            </div>
          </details>

          {problem && (
            <p role="alert" className="text-sm text-risk-critical">
              {problem}
            </p>
          )}

          <button
            type="submit"
            disabled={feed.isFetching}
            className={pixelButton({ variant: "cyan", className: "self-start" })}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {feed.isFetching ? "Running…" : "Run simulation"}
          </button>
        </>
      )}
    </form>
  );
}

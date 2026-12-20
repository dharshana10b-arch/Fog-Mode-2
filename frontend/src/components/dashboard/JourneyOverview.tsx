import { Route, TrainFront } from "lucide-react";

import type { JourneySnapshot, PassengerJourneyMeta } from "@/types/fogmode";

import { Panel, Stat } from "./Panel";
import { toneStyle } from "./tones";

export function JourneyOverview({
  snapshot,
  tone,
  journeyMeta,
}: {
  snapshot: JourneySnapshot;
  tone: string;
  journeyMeta?: PassengerJourneyMeta | null;
}) {
  const { journey } = snapshot;
  const originName = journey.origin ?? journeyMeta?.origin ?? null;
  const connectingName = journey.connectingStation ?? journeyMeta?.interchange ?? null;
  const destinationName = journey.destination ?? journeyMeta?.destination ?? null;
  const departureTime = journey.scheduledDeparture ?? journeyMeta?.firstTrainDeparture ?? null;
  const usedLocalStations =
    journey.origin === null &&
    journeyMeta !== null &&
    journeyMeta !== undefined &&
    (journeyMeta.origin !== "" || journeyMeta.interchange !== "" || journeyMeta.destination !== "");

  const stops = [
    {
      name: originName,
      role: "Origin",
      time: departureTime ? `Dep ${departureTime}` : "",
    },
    {
      name: connectingName,
      role: "Interchange",
      time: journey.platform ?? `Arr ${journey.scheduledArrival}`,
    },
    { name: destinationName, role: "Destination", time: "Final stop" },
  ];
  const unnamed = stops.some((stop) => stop.name === null);

  return (
    <Panel
      title="Journey Overview"
      icon={Route}
      className="lg:col-span-7"
      aside={
        journeyMeta?.label ? (
          <span className="truncate text-xs text-muted-foreground">{journeyMeta.label}</span>
        ) : undefined
      }
    >
      {/* The route drawn as a line map */}
      <ol className="relative grid grid-cols-3 gap-2" style={toneStyle(tone)}>
        <span
          aria-hidden="true"
          className="absolute left-[16.6%] right-[16.6%] top-[9px] h-1 bg-[repeating-linear-gradient(90deg,var(--wood)_0_8px,transparent_8px_14px)] opacity-60"
        />
        {stops.map((stop, index) => (
          <li key={stop.role} className="relative flex min-w-0 flex-col items-center text-center">
            <span
              className={
                index === 1
                  ? "h-5 w-5 rounded-full border-4 border-card bg-(color:--tone) shadow-[0_0_14px_var(--tone)]"
                  : "h-5 w-5 rounded-full border-4 border-card bg-muted-foreground"
              }
            />
            <p className="mt-3 text-xs uppercase tracking-wider text-muted-foreground">
              {stop.role}
            </p>
            <p className="mt-1 w-full truncate font-pixel text-base text-foreground sm:text-xl">
              {stop.name ?? "—"}
            </p>
            <p className="text-xs text-muted-foreground">{stop.time}</p>
          </li>
        ))}
      </ol>

      {unnamed ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {journey.route ? `Route ${journey.route}. ` : ""}Station names, the origin departure and
          the platform are not part of the backend&apos;s simulation data. Use &ldquo;Add a
          Journey&rdquo; to attach corridor stations locally.
        </p>
      ) : usedLocalStations ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {journey.route ? `Simulated route ${journey.route}. ` : ""}Stations and origin departure
          were entered locally; arrival, ETA range, and alert states come from the backend
          simulation.
        </p>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {[
          { label: "First train (incoming)", name: journey.inboundTrain },
          { label: "Connecting train", name: journey.connectingTrain },
        ].map((train) => (
          <div
            key={train.label}
            className="flex min-w-0 items-center gap-3 rounded-xl bg-muted/60 p-3"
          >
            <TrainFront className="h-5 w-5 shrink-0 text-link" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{train.label}</p>
              <p className="truncate font-medium text-foreground">{train.name}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 border-t-2 border-border pt-5 sm:grid-cols-4">
        <Stat
          label="Scheduled dep."
          value={departureTime ?? "—"}
          hint={originName ?? "Not provided"}
        />
        <Stat
          label="Scheduled arr."
          value={journey.scheduledArrival}
          hint={connectingName ?? "At interchange"}
        />
        <Stat
          label="Estimated arr."
          value={<span style={{ color: tone }}>{journey.estimatedArrival ?? "—"}</span>}
          hint="Latest simulated ETA"
        />
        <Stat
          label="Connection dep."
          value={journey.connectingDeparture}
          hint={journey.platform ?? "Connecting train"}
        />
      </div>
    </Panel>
  );
}

import { useEffect, useState, type FormEvent } from "react";

import { pixelButton } from "@/components/site/pixelButton";
import { setStations, useLiveSession } from "@/services/liveSession";

const FIELD =
  "w-full min-h-11 rounded-lg border-2 border-input bg-background px-3 py-2 font-mono text-sm uppercase text-foreground focus-visible:outline-2 focus-visible:outline-link";

/**
 * The two stations a recovery search needs. The live journey response names trains and a route
 * but no stations, so they are asked for rather than assumed.
 */
export function RecoveryStations({ passenger = false }: { passenger?: boolean }) {
  const { stations } = useLiveSession();
  const [current, setCurrent] = useState(stations.current);
  const [destination, setDestination] = useState(stations.destination);

  useEffect(() => {
    setCurrent(stations.current);
    setDestination(stations.destination);
  }, [stations.current, stations.destination]);

  const same =
    current.trim() !== "" && current.trim().toUpperCase() === destination.trim().toUpperCase();

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!same) setStations({ current, destination });
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
      <p className="text-xs text-muted-foreground">
        {passenger
          ? "Enter station codes (for example CNB and LKO) to check later trains."
          : "The backend's simulation does not name stations. Enter station codes from the simulated corridor dataset (for example CNB → LKO, CNB → PRYJ, or LKO → GKP) to search for alternatives."}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          {passenger ? "Change station" : "Connecting station"}
          <input
            required
            placeholder="CNB"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            className={FIELD}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
          Destination
          <input
            required
            placeholder="LKO"
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            className={FIELD}
          />
        </label>
        <button
          type="submit"
          className={pixelButton({
            variant: "cyan",
            className: "col-span-2 min-h-11 px-3 py-1.5 text-sm sm:col-span-1",
          })}
        >
          {passenger ? "Check backup trains" : "Find alternatives"}
        </button>
      </div>
      {same && (
        <p role="alert" className="text-xs text-risk-critical">
          The two stations must be different.
        </p>
      )}
    </form>
  );
}

import { ArrowRight, LifeBuoy, Loader2, TrainFront } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import {
  fetchNetworkRecovery,
  NO_NETWORK_RESULTS_TEXT,
  SUGGESTION_NOT_BOOKED,
  TIMETABLE_DISCLAIMER,
  toNetworkRecoveryRequest,
  UNKNOWN_SEAT_NOTE,
  type NetworkOptionView,
} from "@/services/railNetwork";

import { Panel } from "./Panel";

function NetworkOptionCard({ option }: { option: NetworkOptionView }) {
  const daySuffix = option.arrivalDayOffset > 0 ? ` (+${option.arrivalDayOffset}d)` : "";
  const headingTrains = option.isDirect
    ? `${option.primaryTrainNumber} ${option.primaryTrainName}`
    : `${option.legs.map((l) => `${l.trainNumber} ${l.trainName}`).join(" → ")}`;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border-l-4 border-muted-foreground/50 bg-muted/50 p-3.5 transition-colors hover:bg-muted">
      <div className="min-w-0">
        <p className="flex items-start gap-1.5 font-medium text-foreground">
          <TrainFront className="mt-0.5 h-4 w-4 shrink-0 text-link" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {option.isDirect ? (
              <>
                <span className="font-num font-bold tabular-nums">{option.primaryTrainNumber}</span>{" "}
                {option.primaryTrainName}
              </>
            ) : (
              headingTrains
            )}
          </span>
        </p>

        <p className="mt-1 flex flex-wrap items-center gap-1.5 font-num text-lg font-bold tabular-nums text-foreground">
          <span>{option.departs}</span>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <span>
            {option.arrives}
            {daySuffix && (
              <span className="ml-1 text-xs font-medium text-muted-foreground">{daySuffix}</span>
            )}
          </span>
        </p>

        {option.deltaLabel && (
          <p className="mt-0.5 text-xs font-medium text-foreground/85">{option.deltaLabel}</p>
        )}

        {!option.isDirect && option.legs.length >= 2 && (
          <ol
            aria-label="Journey legs"
            className="mt-2.5 flex flex-col gap-1.5 border-l-2 border-border pl-3 text-xs text-muted-foreground"
          >
            {option.legs.map((leg, idx) => (
              <li
                key={`${leg.trainNumber}-${leg.fromStation}-${leg.toStation}`}
                className="flex flex-col gap-1"
              >
                <div>
                  <span className="font-num font-bold tabular-nums text-foreground">
                    {leg.trainNumber}
                  </span>{" "}
                  <span className="text-foreground">{leg.trainName}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    <span className="font-num font-semibold text-foreground">
                      {leg.fromStation}
                    </span>{" "}
                    {leg.fromStationName}{" "}
                    <span className="font-num tabular-nums text-foreground">{leg.departure}</span>
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="font-num font-semibold text-foreground">{leg.toStation}</span>{" "}
                    {leg.toStationName}{" "}
                    <span className="font-num tabular-nums text-foreground">{leg.arrival}</span>
                  </span>
                </div>
                {idx === 0 && option.changeStation && (
                  <p className="rounded-md bg-background/70 px-2 py-1 text-xs text-foreground">
                    Change at <span className="font-num font-bold">{option.changeStation}</span>
                    {option.changeStationName && option.changeStationName !== option.changeStation
                      ? ` (${option.changeStationName})`
                      : ""}{" "}
                    ·{" "}
                    <span className="font-num font-bold tabular-nums">
                      {option.transferMinutes} min
                    </span>{" "}
                    wait
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}

        <p className="mt-2 text-xs text-muted-foreground">{option.note || UNKNOWN_SEAT_NOTE}</p>
        <p className="mt-0.5 text-xs font-medium text-foreground/80">{SUGGESTION_NOT_BOOKED}</p>
      </div>

      <span className="shrink-0 rounded-full border border-muted-foreground/40 bg-muted px-3 py-1 font-pixel text-xs text-muted-foreground">
        UNKNOWN
      </span>
    </li>
  );
}

/**
 * Prominent timetable-based backup trains section backed by POST /recovery/network.
 * Falls back silently to `fallback` (if provided) or the clean empty-timetable notice
 * when the API is unreachable. Never displays raw errors or claims seats are free.
 */
export function NetworkRecoverySection({
  fromStation,
  toStation,
  earliestDeparture,
  plannedArrival,
  excludeTrainNumber,
  missedOrSevere = false,
  fallback,
}: {
  fromStation: string | null;
  toStation: string | null;
  earliestDeparture: string;
  plannedArrival?: string | null;
  excludeTrainNumber?: string | null;
  missedOrSevere?: boolean;
  fallback?: ReactNode;
}) {
  const [state, setState] = useState<{
    key: string;
    loading: boolean;
    reachable: boolean;
    options: NetworkOptionView[];
  }>({ key: "", loading: true, reachable: true, options: [] });

  const requestKey = [
    fromStation ?? "",
    toStation ?? "",
    earliestDeparture,
    plannedArrival ?? "",
    excludeTrainNumber ?? "",
  ].join("|");

  useEffect(() => {
    if (!fromStation || !toStation || !earliestDeparture) {
      setState({ key: requestKey, loading: false, reachable: true, options: [] });
      return;
    }
    let cancelled = false;
    setState((prev) =>
      prev.key === requestKey
        ? prev
        : { key: requestKey, loading: true, reachable: true, options: [] },
    );
    const body = toNetworkRecoveryRequest({
      fromStation,
      toStation,
      earliestDeparture,
      plannedArrival: plannedArrival ?? null,
      maxResults: 8,
    });
    void fetchNetworkRecovery(body, { excludeTrainNumber: excludeTrainNumber ?? null }).then(
      (res) => {
        if (cancelled) return;
        setState({
          key: requestKey,
          loading: false,
          reachable: res.reachable,
          options: res.options,
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [requestKey, fromStation, toStation, earliestDeparture, plannedArrival, excludeTrainNumber]);

  const title = missedOrSevere
    ? "Other ways to reach your destination"
    : `If you miss it: next trains to ${toStation ?? "your destination"}`;

  if (!state.loading && !state.reachable && fallback) {
    return <>{fallback}</>;
  }

  return (
    <Panel
      title={title}
      icon={LifeBuoy}
      className="lg:col-span-7"
      aside={
        toStation ? (
          <span className="shrink-0 font-num text-xs text-muted-foreground">
            {fromStation ? `${fromStation} → ${toStation}` : `To ${toStation}`}
          </span>
        ) : undefined
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">{TIMETABLE_DISCLAIMER}</p>

      {state.loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-link" aria-hidden="true" />
          <span>Looking up next trains…</span>
        </div>
      ) : state.options.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{NO_NETWORK_RESULTS_TEXT}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {state.options.map((option) => (
            <NetworkOptionCard key={option.id} option={option} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

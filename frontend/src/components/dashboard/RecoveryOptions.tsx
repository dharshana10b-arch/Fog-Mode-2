import { ArrowRight, LifeBuoy } from "lucide-react";

import { useRecoveryBoard } from "@/hooks/useRecoveryBoard";
import type { JourneySnapshot, RecoveryOption, ReservationStatus } from "@/types/fogmode";

import { Panel } from "./Panel";
import { RecoveryStations } from "./RecoveryStations";
import { STATUS_TONE, toneStyle } from "./tones";

const STATUS_RANK: Record<ReservationStatus, number> = {
  CONFIRMED: 0,
  RAC: 1,
  WAITLISTED: 2,
  UNKNOWN: 3,
  UNAVAILABLE: 4,
};

export function sortRecoveryOptions(options: RecoveryOption[]): RecoveryOption[] {
  return [...options].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]);
}

function OptionRow({ option, passenger }: { option: RecoveryOption; passenger: boolean }) {
  return (
    <li
      style={toneStyle(STATUS_TONE[option.status])}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border-l-4 border-(color:--tone) bg-muted/50 p-3 transition-colors hover:bg-muted"
    >
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground">{option.train}</p>
        <p className="flex items-center gap-1.5 font-num font-bold text-lg tabular-nums text-muted-foreground">
          {option.departs}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          {option.arrives}
        </p>
        <p className="text-xs text-muted-foreground">{option.note}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Unreserved coaches: seat count not available.
        </p>
        {passenger && (
          <p className="mt-0.5 text-xs font-medium text-foreground/80">
            Suggestion only, not booked
          </p>
        )}
      </div>
      <span className="shrink-0 border border-(color:--tone) bg-(color:--tone)/15 rounded-full px-3 py-1 font-pixel text-xs text-(color:--tone)">
        {option.status}
      </span>
    </li>
  );
}

export function RecoveryOptions({
  snapshot,
  passenger = false,
  missedOrSevere = false,
}: {
  snapshot: JourneySnapshot;
  passenger?: boolean;
  missedOrSevere?: boolean;
}) {
  const recovery = useRecoveryBoard(snapshot);
  const { board } = recovery;
  const destination = snapshot.journey.destination;

  const sortedOptions = board ? sortRecoveryOptions(board.options) : [];
  const sortedUnavailable = board ? sortRecoveryOptions(board.unavailable) : [];

  const allCombined = passenger
    ? sortRecoveryOptions([...sortedOptions, ...sortedUnavailable])
    : [];

  return (
    <Panel
      title={
        passenger
          ? missedOrSevere
            ? "Other ways to reach your destination"
            : "Backup trains"
          : "Recovery Options"
      }
      icon={LifeBuoy}
      className="lg:col-span-7"
      aside={
        passenger ? (
          destination ? (
            <span className="text-xs text-muted-foreground">To {destination}</span>
          ) : undefined
        ) : (
          <span className="text-xs text-muted-foreground">
            {recovery.live
              ? board
                ? `Backend: ${board.status?.replace("_", " ")}`
                : "Backend search"
              : destination
                ? `To ${destination}`
                : ""}
          </span>
        )
      }
    >
      {recovery.live && <RecoveryStations passenger={passenger} />}

      {recovery.needsStations ? (
        passenger ? (
          <p className="py-4 text-sm text-muted-foreground">
            Enter your change station and destination above to look up later trains.
          </p>
        ) : null
      ) : recovery.isPending ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {passenger
            ? "Checking later trains for your route…"
            : "Asking the backend for alternative services…"}
        </p>
      ) : recovery.error ? (
        <div role="alert" className="py-6 text-center text-sm text-muted-foreground">
          <p>
            {passenger
              ? "We couldn't find a direct alternative in our sample data."
              : recovery.error instanceof Error
                ? recovery.error.message
                : "The recovery search failed."}
          </p>
          <button type="button" onClick={recovery.retry} className="mt-2 min-h-11 px-4 underline">
            Try again
          </button>
        </div>
      ) : board ? (
        <>
          {!passenger && board.message && (
            <p className="mt-3 text-sm text-foreground">{board.message}</p>
          )}
          {(passenger ? allCombined : sortedOptions).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {passenger
                ? "We couldn't find a direct alternative in our sample data."
                : "No later trains are listed for this route right now."}
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {(passenger ? allCombined : sortedOptions).map((option) => (
                <OptionRow key={option.train} option={option} passenger={passenger} />
              ))}
            </ul>
          )}
          {!passenger && sortedUnavailable.length > 0 && (
            <>
              <p className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
                Later services that cannot be booked
              </p>
              <ul className="mt-2 flex flex-col gap-2">
                {sortedUnavailable.map((option) => (
                  <OptionRow key={option.train} option={option} passenger={false} />
                ))}
              </ul>
            </>
          )}
          {board.disclaimer && !passenger && (
            <p className="mt-3 text-xs text-muted-foreground">{board.disclaimer}</p>
          )}
        </>
      ) : null}

      <p className="mt-3 text-xs text-muted-foreground">
        {passenger
          ? "Suggestion only, not booked. A separate valid ticket is required to board another train."
          : "Reservation statuses are simulated. Nothing is booked from this screen."}
      </p>
    </Panel>
  );
}

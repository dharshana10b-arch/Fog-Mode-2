import { ArrowRight } from "lucide-react";
import { useRef } from "react";

import { useReveal } from "@/animations/useReveal";
import { STATUS_TONE, toneStyle } from "@/components/dashboard/tones";
import { useJourneyFeed } from "@/hooks/useJourneyFeed";

import { SectionHeading } from "./SectionHeading";

const SCREWS = ["left-2 top-2", "right-2 top-2", "bottom-2 left-2", "bottom-2 right-2"];

/** Scene 7: alternative trains on a vintage wooden departure board. */
export function RecoveryScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);
  const feed = useJourneyFeed();
  // The journey with the most alternatives makes the fullest board.
  const snapshot = feed.data?.snapshots.reduce<
    NonNullable<typeof feed.data>["snapshots"][number] | undefined
  >(
    (best, item) => (!best || item.recovery.length > best.recovery.length ? item : best),
    undefined,
  );
  const rows = snapshot?.recovery ?? [];

  return (
    <section ref={ref} id={id} className="relative scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading
        eyebrow="Alternative journey recovery"
        title="The next train is already on the board"
        tone="amber"
      >
        If the connection is lost, later services are lined up with their reservation status before
        you have to ask.
      </SectionHeading>

      <div
        data-reveal
        className="relative mx-auto mt-10 max-w-4xl rounded-3xl bg-linear-to-b from-wood to-wood-deep p-4 shadow-[0_24px_50px_-20px_oklch(0.38_0.055_42/0.7)] sm:p-6"
      >
        {SCREWS.map((corner) => (
          <span
            key={corner}
            aria-hidden="true"
            className={`absolute h-2 w-2 rounded-full bg-gold ${corner}`}
          />
        ))}
        <div className="rounded-2xl border border-gold/60 bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
            <div className="min-w-0">
              <p className="font-pixel text-xs uppercase tracking-[0.3em] text-highlight">
                Departures
              </p>
              <h3 className="text-balance font-pixel text-xl text-foreground sm:text-2xl">
                {snapshot?.journey.destination
                  ? `Backup trains to ${snapshot.journey.destination}`
                  : "Backup trains"}
              </h3>
            </div>
          </div>

          {feed.isPending ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading the board…</p>
          ) : feed.isError ? (
            <p role="alert" className="py-10 text-center text-sm text-risk-critical">
              The departure board could not be loaded. Please try again in a moment.
            </p>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Open My Journey to check backup trains for your route.
            </p>
          ) : (
            <ul className="flex flex-col">
              {rows.map((option) => (
                <li
                  key={option.train}
                  style={toneStyle(STATUS_TONE[option.status])}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-dashed border-border py-4 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                >
                  <p className="flex items-center gap-1.5 font-num text-lg font-bold tabular-nums text-foreground sm:text-xl">
                    <span className="rounded-md bg-wood-deep px-2 py-1 text-cream">
                      {option.departs}
                    </span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span className="rounded-md bg-muted px-2 py-1">{option.arrives}</span>
                  </p>
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{option.train}</p>
                    <p className="text-xs text-muted-foreground">{option.note}</p>
                  </div>
                  <span className="col-span-2 justify-self-start rounded-full border border-(color:--tone) bg-(color:--tone)/12 px-3 py-1 font-pixel text-xs text-(color:--tone) sm:col-span-1 sm:justify-self-end">
                    {option.status}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-2 border-t-2 border-border pt-3 text-xs text-muted-foreground">
            Suggestion only, not booked. Unreserved coaches: seat count not available.
          </p>
        </div>
      </div>
    </section>
  );
}

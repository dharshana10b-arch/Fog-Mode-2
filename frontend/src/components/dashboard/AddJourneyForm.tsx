import { ArrowLeft, ArrowRight, Check, TrainFront } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { pixelButton } from "@/components/site/pixelButton";
import {
  estimateConnectionFromTimes,
  validateStepStations,
  validateStepTimes,
  validateStepTrains,
  type CustomJourneyInput,
} from "@/services/connectionEstimate";
import { saveJourneyToHistory } from "@/services/journeyHistory";
import {
  extractStationCode,
  fetchStationSuggestions,
  fetchTrainDetails,
  getTrainAutofillTimes,
  type StationOption,
} from "@/services/railNetwork";
import type { TrainLookupResponse } from "@/services/schemas";
import type { SavedJourney } from "@/types/fogmode";

const FIELD =
  "w-full min-h-11 rounded-lg border-2 border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-link";
const LABEL = "flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground";

const STEPS = [
  { id: 1, title: "Stations" },
  { id: 2, title: "Trains" },
  { id: 3, title: "Times" },
] as const;

function StationAutocomplete({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  placeholder: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<StationOption[]>([]);
  const [query, setQuery] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justSelectedRef = useRef(false);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    if (justSelectedRef.current) {
      justSelectedRef.current = false;
      return;
    }
    if (!open || query.trim().length < 1) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    timerRef.current = setTimeout(() => {
      void fetchStationSuggestions(query.trim(), 8).then((items) => {
        if (cancelled) return;
        setSuggestions(items);
      });
    }, 180);
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query, open]);

  return (
    <div className="relative flex min-w-0 flex-col gap-1">
      <label className={LABEL}>
        {label}
        <input
          type="text"
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-autocomplete="list"
          autoComplete="off"
          required={required}
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          onChange={(event) => {
            const next = event.target.value.toUpperCase();
            setQuery(next);
            onChange(next);
            setOpen(true);
          }}
          placeholder={placeholder}
          className={`${FIELD} font-num uppercase`}
        />
      </label>
      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border-2 border-border bg-card shadow-lg"
        >
          {suggestions.map((station) => (
            <li key={station.code} role="option" aria-selected={station.code === value}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  justSelectedRef.current = true;
                  setQuery(station.code);
                  onChange(station.code);
                  setSuggestions([]);
                  setOpen(false);
                }}
                className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="shrink-0 font-num font-bold text-foreground">{station.code}</span>
                <span className="truncate text-xs text-muted-foreground">{station.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * 3-step passenger journey entry form:
 * 1) Stations (start, change, destination)
 * 2) Trains (first + connecting: number & name)
 * 3) Times (scheduled arrival, connecting departure, min transfer default 20, optional delay)
 *
 * Saves locally and computes an estimate strictly from the entered times.
 */
export function AddJourneyForm({
  onCreated,
  onCancel,
}: {
  onCreated: (saved: SavedJourney, input: CustomJourneyInput) => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [label, setLabel] = useState("");
  const [origin, setOrigin] = useState("");
  const [interchange, setInterchange] = useState("");
  const [destination, setDestination] = useState("");

  const [firstTrainNumber, setFirstTrainNumber] = useState("");
  const [firstTrainName, setFirstTrainName] = useState("");
  const [connectingTrainNumber, setConnectingTrainNumber] = useState("");
  const [connectingTrainName, setConnectingTrainName] = useState("");

  const [scheduledArrival, setScheduledArrival] = useState("11:15");
  const [connectingDeparture, setConnectingDeparture] = useState("12:00");
  const [connectingArrival, setConnectingArrival] = useState<string | null>(null);
  const [minTransfer, setMinTransfer] = useState("20");
  const [expectedDelay, setExpectedDelay] = useState("0");
  const [firstTrainNotice, setFirstTrainNotice] = useState("");
  const [connectingTrainNotice, setConnectingTrainNotice] = useState("");
  const [error, setError] = useState("");

  const lastFirstLookupRef = useRef("");
  const lastConnectingLookupRef = useRef("");

  const applyTrainLookup = (
    slot: "first" | "connecting",
    train: TrainLookupResponse,
    targetInterchange: string,
    targetDestination: string,
  ) => {
    const info = getTrainAutofillTimes(train, {
      interchange: targetInterchange,
      destination: targetDestination,
    });
    if (slot === "first") {
      if (info.name) setFirstTrainName(info.name);
      if (info.interchangeArrival) {
        setScheduledArrival(info.interchangeArrival);
        setFirstTrainNotice(`Filled name & ${info.interchangeArrival} arrival from timetable`);
      } else {
        setFirstTrainNotice("Filled train name from timetable");
      }
      return;
    }
    if (info.name) setConnectingTrainName(info.name);
    if (info.interchangeDeparture) {
      setConnectingDeparture(info.interchangeDeparture);
      setConnectingTrainNotice(
        `Filled name & ${info.interchangeDeparture} departure from timetable`,
      );
    } else {
      setConnectingTrainNotice("Filled train name from timetable");
    }
    if (info.destinationArrival) {
      setConnectingArrival(info.destinationArrival);
    }
  };

  useEffect(() => {
    const num = firstTrainNumber.trim();
    if (num.length < 4 || num === lastFirstLookupRef.current) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void fetchTrainDetails(num).then((train) => {
        if (cancelled || !train) return;
        lastFirstLookupRef.current = num;
        applyTrainLookup("first", train, interchange, destination);
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [firstTrainNumber, interchange, destination]);

  useEffect(() => {
    const num = connectingTrainNumber.trim();
    if (num.length < 4 || num === lastConnectingLookupRef.current) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void fetchTrainDetails(num).then((train) => {
        if (cancelled || !train) return;
        lastConnectingLookupRef.current = num;
        applyTrainLookup("connecting", train, interchange, destination);
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [connectingTrainNumber, interchange, destination]);

  const nextStep = () => {
    setError("");
    if (step === 1) {
      const problem = validateStepStations({ origin, interchange, destination });
      if (problem) {
        setError(problem);
        return;
      }
      setStep(2);
    } else if (step === 2) {
      const problem = validateStepTrains({
        firstTrainNumber,
        firstTrainName,
        connectingTrainNumber,
        connectingTrainName,
      });
      if (problem) {
        setError(problem);
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (step < 3) {
      nextStep();
      return;
    }

    const minTransferNum = Number(minTransfer);
    const delayTrimmed = expectedDelay.trim();
    const delayNum = delayTrimmed === "" ? null : Number(delayTrimmed);

    const problem = validateStepTimes({
      scheduledArrival,
      connectingDeparture,
      minTransferMinutes: minTransferNum,
      expectedDelayMinutes: delayNum,
    });
    if (problem) {
      setError(problem);
      return;
    }

    setError("");
    const normOrigin = extractStationCode(origin);
    const normInterchange = extractStationCode(interchange);
    const normDestination = extractStationCode(destination);
    const input: CustomJourneyInput = {
      label: label.trim() || `${normOrigin} to ${normDestination}`,
      origin: normOrigin,
      interchange: normInterchange,
      destination: normDestination,
      firstTrainNumber: firstTrainNumber.trim(),
      firstTrainName: firstTrainName.trim(),
      connectingTrainNumber: connectingTrainNumber.trim(),
      connectingTrainName: connectingTrainName.trim(),
      scheduledArrival: scheduledArrival.trim(),
      connectingDeparture: connectingDeparture.trim(),
      ...(connectingArrival ? { connectingArrival } : {}),
      minTransferMinutes: Math.round(minTransferNum),
      expectedDelayMinutes: delayNum === null ? null : Math.round(delayNum),
    };

    const est = estimateConnectionFromTimes(input);
    const saved = saveJourneyToHistory({
      label: input.label ?? `${normOrigin} to ${normDestination}`,
      origin: normOrigin,
      interchange: normInterchange,
      destination: normDestination,
      custom: {
        firstTrainNumber: input.firstTrainNumber,
        firstTrainName: input.firstTrainName,
        connectingTrainNumber: input.connectingTrainNumber,
        connectingTrainName: input.connectingTrainName,
        scheduledArrival: input.scheduledArrival,
        connectingDeparture: input.connectingDeparture,
        ...(connectingArrival ? { connectingArrival } : {}),
        minTransferMinutes: input.minTransferMinutes,
        expectedDelayMinutes: input.expectedDelayMinutes ?? null,
      },
      lastSummary: {
        risk: est.risk,
        connectionMissed: est.risk === "CRITICAL",
        actualArrival: est.expectedArrival ?? input.scheduledArrival,
        scheduledArrival: input.scheduledArrival,
        connectingDeparture: input.connectingDeparture,
        incomingTrain: `${input.firstTrainNumber} ${input.firstTrainName}`,
        connectingTrain: `${input.connectingTrainNumber} ${input.connectingTrainName}`,
        headline: est.headline,
        simulatedTime: input.scheduledArrival,
      },
    });

    onCreated(saved, input);
  };

  return (
    <form onSubmit={handleSubmit} className="pixel-panel flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-pixel text-2xl text-foreground">Add your journey</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Saved on this device only. Results are an estimate from your entered times.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-full border-2 border-border px-4 text-sm text-foreground hover:border-link hover:text-link"
          >
            Back
          </button>
        )}
      </div>

      {/* Stepper */}
      <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((item) => {
          const active = item.id === step;
          const done = item.id < step;
          return (
            <li
              key={item.id}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-medium ${
                active
                  ? "border-link bg-link/15 text-foreground"
                  : done
                    ? "border-risk-safe/60 bg-risk-safe/10 text-foreground"
                    : "border-border bg-muted/40 text-muted-foreground"
              }`}
            >
              <span className="font-num font-bold tabular-nums">
                {done ? <Check className="h-4 w-4 text-risk-safe" aria-hidden="true" /> : item.id}
              </span>
              <span className="truncate">{item.title}</span>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <div className="grid gap-4">
          <label className={LABEL}>
            Trip name (optional)
            <input
              type="text"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Morning trip to Lucknow"
              className={FIELD}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <StationAutocomplete
              label="Start station"
              required
              value={origin}
              onChange={setOrigin}
              placeholder="MAS"
            />
            <StationAutocomplete
              label="Change station"
              required
              value={interchange}
              onChange={setInterchange}
              placeholder="BZA"
            />
            <StationAutocomplete
              label="Destination"
              required
              value={destination}
              onChange={setDestination}
              placeholder="NDLS"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Type a station code or name to pick from the timetable, or enter any code manually.
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-5 sm:grid-cols-2">
          <fieldset className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4">
            <legend className="px-1 font-pixel text-base text-foreground">First train</legend>
            <label className={LABEL}>
              Train number
              <input
                required
                value={firstTrainNumber}
                onChange={(event) => {
                  lastFirstLookupRef.current = "";
                  setFirstTrainNotice("");
                  setFirstTrainNumber(event.target.value);
                }}
                onBlur={() => {
                  const num = firstTrainNumber.trim();
                  if (num.length >= 3 && num !== lastFirstLookupRef.current) {
                    void fetchTrainDetails(num).then((train) => {
                      if (!train) return;
                      lastFirstLookupRef.current = num;
                      applyTrainLookup("first", train, interchange, destination);
                    });
                  }
                }}
                placeholder="12615"
                className={`${FIELD} font-num`}
              />
            </label>
            <label className={LABEL}>
              Train name
              <input
                required
                value={firstTrainName}
                onChange={(event) => setFirstTrainName(event.target.value)}
                placeholder="Grand Trunk Express"
                className={FIELD}
              />
            </label>
            {firstTrainNotice && (
              <p className="font-num text-xs text-muted-foreground">{firstTrainNotice}</p>
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4">
            <legend className="px-1 font-pixel text-base text-foreground">Connecting train</legend>
            <label className={LABEL}>
              Train number
              <input
                required
                value={connectingTrainNumber}
                onChange={(event) => {
                  lastConnectingLookupRef.current = "";
                  setConnectingTrainNotice("");
                  setConnectingArrival(null);
                  setConnectingTrainNumber(event.target.value);
                }}
                onBlur={() => {
                  const num = connectingTrainNumber.trim();
                  if (num.length >= 3 && num !== lastConnectingLookupRef.current) {
                    void fetchTrainDetails(num).then((train) => {
                      if (!train) return;
                      lastConnectingLookupRef.current = num;
                      applyTrainLookup("connecting", train, interchange, destination);
                    });
                  }
                }}
                placeholder="12621"
                className={`${FIELD} font-num`}
              />
            </label>
            <label className={LABEL}>
              Train name
              <input
                required
                value={connectingTrainName}
                onChange={(event) => setConnectingTrainName(event.target.value)}
                placeholder="Tamil Nadu Express"
                className={FIELD}
              />
            </label>
            {connectingTrainNotice && (
              <p className="font-num text-xs text-muted-foreground">{connectingTrainNotice}</p>
            )}
          </fieldset>
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={LABEL}>
            Scheduled arrival at change station
            <input
              type="time"
              required
              value={scheduledArrival}
              onChange={(event) => setScheduledArrival(event.target.value)}
              className={`${FIELD} font-num`}
            />
          </label>
          <label className={LABEL}>
            Connecting train departs
            <input
              type="time"
              required
              value={connectingDeparture}
              onChange={(event) => setConnectingDeparture(event.target.value)}
              className={`${FIELD} font-num`}
            />
          </label>
          <label className={LABEL}>
            Minimum time to change trains (minutes)
            <input
              type="number"
              min={0}
              step={1}
              required
              value={minTransfer}
              onChange={(event) => setMinTransfer(event.target.value)}
              className={`${FIELD} font-num`}
            />
          </label>
          <label className={LABEL}>
            Current delay in minutes (leave blank if unknown)
            <input
              type="number"
              min={0}
              step={1}
              value={expectedDelay}
              onChange={(event) => setExpectedDelay(event.target.value)}
              placeholder="0"
              className={`${FIELD} font-num`}
            />
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-risk-critical">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-border pt-4">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => {
              setError("");
              setStep((step - 1) as 1 | 2);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-border px-4 text-sm font-medium text-foreground hover:border-link hover:text-link"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </button>
        ) : (
          <span className="text-xs text-muted-foreground">Step 1 of 3</span>
        )}

        {step < 3 ? (
          <button
            key="next-step"
            type="button"
            onClick={(event) => {
              event.preventDefault();
              nextStep();
            }}
            className={pixelButton({ variant: "cyan", className: "min-h-11" })}
          >
            Next
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            key="submit-journey"
            type="submit"
            className={pixelButton({ variant: "cyan", className: "min-h-11" })}
          >
            <TrainFront className="h-4 w-4" aria-hidden="true" />
            Check my connection
          </button>
        )}
      </div>
    </form>
  );
}

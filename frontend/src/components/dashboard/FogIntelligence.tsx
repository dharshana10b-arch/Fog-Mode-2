import { CloudFog } from "lucide-react";

import type { JourneySnapshot } from "@/types/fogmode";

import { Panel, Stat } from "./Panel";

export function FogIntelligence({ snapshot }: { snapshot: JourneySnapshot }) {
  const { fog } = snapshot;
  return (
    <Panel title="Fog Intelligence" icon={CloudFog} className="lg:col-span-5">
      {/* A strip of track disappearing into drifting fog */}
      <div className="relative h-24 overflow-hidden rounded-xl border border-border bg-linear-to-b from-powder to-lilac">
        <span className="absolute inset-x-0 bottom-5 h-1 bg-[repeating-linear-gradient(90deg,var(--rail)_0_10px,transparent_10px_16px)]" />
        <span className="absolute bottom-6 left-6 h-4 w-9 bg-amber shadow-[0_0_12px_var(--amber)]" />
        <span
          aria-hidden="true"
          className="animate-fog-drift absolute inset-y-0 left-0 w-[200%] bg-[repeating-linear-gradient(90deg,transparent_0,var(--fog)_12%,transparent_25%)] blur-md"
          style={{ opacity: 0.15 + fog.intensity * 0.7 }}
        />
        <p className="absolute right-3 top-2 font-pixel text-sm text-foreground">{fog.condition}</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <Stat
          label="Visibility"
          value={fog.visibilityMeters === null ? "—" : `${fog.visibilityMeters} m`}
          hint={fog.visibilityMeters === null ? "Not reported" : "Simulated conditions"}
        />
        <Stat
          label="Observation age"
          value={fog.observationAgeMinutes === null ? "—" : `${fog.observationAgeMinutes} min`}
          hint={
            fog.observationAgeMinutes === null
              ? "No matching observation"
              : fog.observationAgeMinutes > 10
                ? "Old reading — trusted less"
                : "Recent reading"
          }
        />
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Added uncertainty from fog</span>
          <span>{fog.uncertaintyLabel ?? `${Math.round(fog.intensity * 100)}%`}</span>
        </div>
        <div className="mt-1.5 flex gap-1" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className={
                i < Math.round(fog.intensity * 10)
                  ? "h-3 flex-1 rounded-full bg-accent"
                  : "h-3 flex-1 rounded-full bg-muted"
              }
            />
          ))}
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{fog.effect}</p>
    </Panel>
  );
}

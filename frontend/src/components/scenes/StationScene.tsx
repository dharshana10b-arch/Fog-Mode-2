import { FOCUS } from "@/animations/geometry";
import { IMAGES } from "@/assets/images";
import { LampGlow } from "@/components/animations/LampGlow";
import { Snowfall } from "@/components/animations/Snowfall";
import { cn } from "@/lib/utils";

import { Stage } from "./Stage";

/** Scene 2: inside the station, where the problem is introduced. */
export function StationScene({ cinematic }: { cinematic: boolean }) {
  return (
    <div
      data-station
      className={cn(
        "overflow-hidden bg-navy-deep",
        cinematic ? "absolute inset-0 z-20" : "relative h-svh",
      )}
    >
      <Stage data-station-stage focusX={FOCUS.station}>
        <img
          src={IMAGES.station}
          alt="Pixel-art station waiting hall: passengers on wooden benches under a large clock and departure boards, snow falling outside, and a young woman anxiously checking her phone"
          width={1792}
          height={1008}
          loading="lazy"
          className="pixelated absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
        {/* Snow keeps falling beyond the windows, either side of the passenger. */}
        <div className="absolute left-[27%] top-[20%] h-[44%] w-[15.5%] overflow-hidden opacity-80">
          <Snowfall density={2.4} />
        </div>
        <div className="absolute left-[57%] top-[20%] h-[44%] w-[16%] overflow-hidden opacity-80">
          <Snowfall density={2.4} />
        </div>
        {/* Second hand on the station clock */}
        <span
          aria-hidden="true"
          className="animate-clock-hand absolute left-[16.45%] top-[12.7%] block h-[3.7em] w-[0.18em] origin-bottom bg-risk-critical"
        />
        <LampGlow x={49.8} y={8.5} size={16} />
        <LampGlow x={30.4} y={21} size={11} delay={1.1} />
        <LampGlow x={49.8} y={20.5} size={11} delay={0.5} />
        <LampGlow x={23.7} y={32} size={9} delay={2} />
        <LampGlow x={75.9} y={38.5} size={9} delay={1.6} />
        <LampGlow x={85.4} y={32} size={9} delay={0.3} />
        <LampGlow x={49.7} y={55.1} size={9} tone="cyan" delay={0.8} />
      </Stage>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-navy-deep/95 via-navy-deep/40 to-transparent" />

      <div
        className={cn(
          "absolute inset-x-0 bottom-0 px-6 pb-[8svh]",
          !cinematic && "mx-auto grid max-w-6xl gap-8 md:grid-cols-2 md:items-end",
        )}
      >
        <div
          data-caption="1"
          className={cn(
            "mx-auto max-w-3xl text-center",
            cinematic && "absolute inset-x-6 bottom-[8svh]",
          )}
        >
          <p className="mb-3 font-pixel text-sm uppercase tracking-[0.3em] text-amber">
            Inside the station
          </p>
          <h2
            className={cn(
              "text-shadow-pixel text-balance font-pixel leading-tight text-snow",
              cinematic ? "text-3xl sm:text-5xl" : "text-2xl sm:text-3xl",
            )}
          >
            One delayed train can disrupt an entire journey.
          </h2>
          <p className="text-shadow-pixel mx-auto mt-4 max-w-xl text-snow/85 sm:text-lg">
            The departure board flickers. Somewhere down the line, fog has slowed everything — and
            every passenger here is doing the same sum in their head.
          </p>
        </div>
        <div
          data-caption="2"
          className={cn(
            "mx-auto max-w-3xl text-center",
            cinematic && "absolute inset-x-6 bottom-[8svh]",
          )}
        >
          <p className="mb-3 font-pixel text-sm uppercase tracking-[0.3em] text-cyan">
            One passenger, one question
          </p>
          <h2
            className={cn(
              "text-shadow-pixel text-balance font-pixel leading-tight text-snow",
              cinematic ? "text-3xl sm:text-5xl" : "text-2xl sm:text-3xl",
            )}
          >
            Will my connection leave before I arrive?
          </h2>
          <p className="text-shadow-pixel mx-auto mt-4 max-w-xl text-snow/85 sm:text-lg">
            She checks her phone again. Her connecting train might depart before her delayed one
            pulls in — and nobody has told her what to do.
          </p>
        </div>
      </div>
    </div>
  );
}

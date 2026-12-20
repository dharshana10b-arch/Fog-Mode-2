import { Link } from "@tanstack/react-router";
import { ChevronsDown } from "lucide-react";

import { FOCUS } from "@/animations/geometry";
import { IMAGES } from "@/assets/images";
import { LampGlow } from "@/components/animations/LampGlow";
import { Locomotive } from "@/components/animations/Locomotive";
import { RailSignal } from "@/components/animations/RailSignal";
import { Snowfall } from "@/components/animations/Snowfall";
import { pixelButton } from "@/components/site/pixelButton";
import { cn } from "@/lib/utils";

import { Stage } from "./Stage";

interface HeroSceneProps {
  cinematic: boolean;
  onExplore: () => void;
}

/** Scene 1: the winter railway world. */
export function HeroScene({ cinematic, onExplore }: HeroSceneProps) {
  return (
    <div
      className={cn(
        "overflow-hidden bg-navy-deep",
        cinematic ? "absolute inset-0 z-10" : "relative h-svh",
      )}
    >
      <Stage data-hero-stage focusX={FOCUS.hero} className="will-change-transform">
        <img
          src={IMAGES.hero}
          alt="Pixel-art winter night: snowy mountains behind a small wooden railway station with glowing lanterns and waiting passengers"
          width={1792}
          height={1008}
          fetchPriority="high"
          className="pixelated absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
        <LampGlow x={51} y={50.4} size={13} />
        <LampGlow x={97.6} y={48.3} size={13} delay={1.3} />
        <LampGlow x={79.5} y={62} size={20} delay={0.6} />
        <LampGlow x={57.8} y={59.8} size={7} delay={2.1} />
        <LampGlow x={88.2} y={59.2} size={7} delay={0.9} />
        <RailSignal className="bottom-[19%] left-[31%]" />
        <Locomotive />
      </Stage>

      <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-navy-deep/85 via-navy-deep/25 to-transparent" />
      <Snowfall density={1.4} />

      <div
        data-hero-copy
        className="absolute inset-x-0 top-0 flex flex-col items-center px-6 pt-[max(5.75rem,14svh)] text-center sm:pt-[max(6.5rem,15svh)]"
      >
        <p className="mb-4 font-pixel text-sm uppercase tracking-[0.3em] text-cyan">
          Railway connection protection
        </p>
        <h1 className="text-shadow-pixel max-w-4xl text-balance font-pixel text-4xl leading-[1.08] text-snow sm:text-6xl lg:text-7xl">
          Every Journey Deserves a Safe Connection.
        </h1>
        <p className="text-shadow-pixel mt-5 max-w-2xl text-pretty text-base text-snow/90 sm:text-lg">
          Meet Fog Mode — intelligent railway connection protection that keeps passengers informed
          when delays, uncertainty and fog threaten their journey.
        </p>
        <div className="mt-7 flex justify-center sm:mt-8">
          <Link
            to="/journey"
            className={pixelButton({
              className: "min-h-14 px-10 py-4 text-lg tracking-wider sm:px-12 sm:text-xl",
            })}
          >
            My Journey
          </Link>
        </div>
      </div>

      <div
        data-scroll-hint
        aria-hidden="true"
        className="glass absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 font-pixel text-xs uppercase tracking-[0.25em] text-snow"
      >
        Scroll to board
        <ChevronsDown className="animate-bounce-hint h-4 w-4 text-amber" />
      </div>
    </div>
  );
}

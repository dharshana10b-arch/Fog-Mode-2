import { IMAGES } from "@/assets/images";

import { Steam } from "./Steam";

/**
 * The steam train crossing the hero from left to right, on a loop.
 * `data-train-scroll` lets the scroll timeline send it out of frame.
 */
export function Locomotive() {
  return (
    <div data-train-scroll className="absolute inset-x-0 bottom-[18.2%] will-change-transform">
      <div className="train-runner animate-train-run w-[78%]">
        <div className="animate-train-bob relative">
          <Steam className="left-[91.5%] top-[-2%]" />
          <img
            src={IMAGES.train}
            alt="A vintage steam locomotive pulling two green carriages"
            width={1400}
            height={234}
            className="pixelated block h-auto w-full select-none"
            draggable={false}
          />
          {/* Headlamp glow */}
          <span className="absolute left-[95%] top-[22%] block h-[5em] w-[9em] -translate-y-1/2 bg-[radial-gradient(closest-side,var(--amber),transparent)] opacity-60 mix-blend-screen" />
        </div>
      </div>
    </div>
  );
}

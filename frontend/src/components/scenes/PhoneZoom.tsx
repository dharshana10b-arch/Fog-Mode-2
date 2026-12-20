import { ChevronsDown } from "lucide-react";

import { FogMark } from "@/components/site/FogMark";

/**
 * Scene 3: the passenger's phone. It starts the size of the phone in the artwork and the
 * scroll timeline grows it until it fills the viewport and becomes the Fog Mode app.
 */
export function PhoneZoom() {
  return (
    <div
      data-phone
      aria-hidden="true"
      className="invisible absolute left-1/2 top-1/2 z-40 -translate-x-1/2 -translate-y-1/2 overflow-hidden border-solid border-navy-deep bg-background shadow-[0_0_80px_10px_color-mix(in_oklab,var(--cyan)_45%,transparent)]"
    >
      <div
        data-phone-inner
        className="absolute left-1/2 top-1/2 flex h-svh w-screen -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-6 bg-[radial-gradient(ellipse_at_50%_35%,var(--navy-soft),var(--navy-deep)_70%)] px-6 text-center"
      >
        <FogMark className="h-24 w-24 sm:h-32 sm:w-32" />
        <p className="font-pixel text-5xl text-snow sm:text-7xl">Fog Mode</p>
        <p className="max-w-md text-lg text-winter">
          Connection protection is watching your journey.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="border-2 border-cyan bg-cyan/15 px-4 py-2 font-pixel text-xl text-cyan">
            WATCH · connection at risk
          </span>
        </div>
        <ChevronsDown className="animate-bounce-hint mt-4 h-7 w-7 text-amber" />

        {/* Dawn: the screen brightens into the daylight world that follows */}
        <div
          data-phone-dawn
          className="daylight invisible absolute inset-0 flex flex-col items-center justify-center gap-5 bg-linear-to-b from-powder via-lilac to-background px-6 text-center opacity-0"
        >
          <span className="absolute left-1/2 top-[38%] h-[70svh] w-[70svh] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,var(--peach),transparent)] opacity-80" />
          <FogMark className="relative h-20 w-20 sm:h-24 sm:w-24" />
          <p className="relative font-pixel text-5xl text-foreground sm:text-7xl">All aboard.</p>
          <p className="relative max-w-md text-lg text-muted-foreground">
            Fog Mode is watching your connection. Settle in by the window.
          </p>
          <ChevronsDown className="animate-bounce-hint relative mt-2 h-7 w-7 text-highlight" />
        </div>
      </div>
    </div>
  );
}

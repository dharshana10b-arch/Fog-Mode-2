import { Link } from "@tanstack/react-router";

import { FogMark } from "./FogMark";

export function SiteFooter() {
  return (
    <footer className="relative border-t-2 border-gold/60 bg-linear-to-b from-wood to-wood-deep px-6 py-10 pb-24 lg:pb-10">
      <div className="mx-auto grid max-w-6xl gap-6 text-sm text-cream/85 md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex items-center gap-3 font-pixel text-xl text-cream">
          <FogMark className="h-8 w-8" />
          Fog Mode
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:justify-end">
          <p className="md:text-right">
            Prototype using sample railway data. Live tracking is coming next.
          </p>
          <Link
            to="/"
            hash="how-it-works"
            className="text-xs text-cream/80 underline decoration-cream/40 underline-offset-4 hover:text-cream"
          >
            How It Works
          </Link>
          <Link
            to="/simulation"
            className="text-xs text-cream/70 underline decoration-cream/40 underline-offset-4 hover:text-cream"
          >
            For judges
          </Link>
        </div>
      </div>
    </footer>
  );
}

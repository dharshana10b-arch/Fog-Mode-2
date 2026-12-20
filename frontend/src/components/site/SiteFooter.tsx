import { FogMark } from "./FogMark";

export function SiteFooter() {
  return (
    <footer className="relative border-t-2 border-gold/60 bg-linear-to-b from-wood to-wood-deep px-6 py-10 pb-24 lg:pb-10">
      <div className="mx-auto grid max-w-6xl gap-6 text-sm text-cream/85 md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex items-center gap-3 font-pixel text-xl text-cream">
          <FogMark className="h-8 w-8" />
          Fog Mode
        </div>
        <p className="md:text-right">
          Prototype using sample railway data. Live tracking is coming next.
        </p>
      </div>
    </footer>
  );
}

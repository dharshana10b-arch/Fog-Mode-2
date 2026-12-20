import { useRef } from "react";

import { gsap, useGSAP } from "@/animations/gsap";
import { IMAGES } from "@/assets/images";

import { Snowfall } from "./Snowfall";

const VISTAS = [IMAGES.vistaMountains, IMAGES.vistaForest, IMAGES.vistaStation];

// Trackside pines that rush past the glass. One 1600-unit tile, drawn twice so it loops.
const PINES = [
  { x: 70, h: 150 },
  { x: 210, h: 104 },
  { x: 390, h: 168 },
  { x: 540, h: 92 },
  { x: 700, h: 138 },
  { x: 900, h: 116 },
  { x: 1060, h: 160 },
  { x: 1230, h: 98 },
  { x: 1390, h: 146 },
  { x: 1520, h: 110 },
];
const TILE = 1600;
const GROUND = 190;

function Pine({ x, h }: { x: number; h: number }) {
  const tiers = [0, 1, 2].map((i) => {
    const top = GROUND - h + i * h * 0.22;
    const bottom = top + h * 0.5;
    const half = h * (0.16 + i * 0.07);
    return { top, bottom, half };
  });
  return (
    <g>
      <rect x={x - 3} y={GROUND - 14} width="6" height="14" fill="var(--wood)" />
      {tiers.map(({ top, bottom, half }) => (
        <g key={top}>
          <polygon
            points={`${x},${top} ${x + half},${bottom} ${x - half},${bottom}`}
            fill="var(--pine)"
          />
          <polygon
            points={`${x},${top} ${x + half * 0.55},${top + (bottom - top) * 0.55} ${x - half * 0.55},${top + (bottom - top) * 0.55}`}
            fill="var(--day-snow)"
          />
        </g>
      ))}
    </g>
  );
}

/**
 * The view from the compartment: sunset scenery that changes as the page scrolls, snow and
 * trackside trees passing outside, framed by the wooden window. Purely decorative; with
 * reduced motion it is a still view of the first landscape.
 */
export function TrainWindow({ eager = false }: { eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = ref.current;
      const host = root?.closest("[data-daylight]");
      if (!root || !host) return;
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({
            defaults: { ease: "none" },
            scrollTrigger: { trigger: host, start: "top bottom", end: "bottom bottom", scrub: 0.8 },
          })
          .fromTo(q("[data-vista-pan]"), { xPercent: 2.5 }, { xPercent: -2.5, duration: 1 }, 0)
          .to(q('[data-vista="1"]'), { autoAlpha: 1, duration: 0.12 }, 0.3)
          .to(q('[data-vista="2"]'), { autoAlpha: 1, duration: 0.12 }, 0.6);
      });
    },
    { scope: ref },
  );

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden bg-linear-to-b from-powder via-lilac to-peach"
    >
      {/* Outside: the landscape */}
      <div data-vista-pan className="absolute inset-y-0 -inset-x-[5%]">
        <div className="animate-vista-sway absolute inset-0">
          {VISTAS.map((art, index) => (
            <img
              key={art}
              data-vista={index}
              src={art}
              alt=""
              width={1792}
              height={1008}
              loading={eager && index === 0 ? "eager" : "lazy"}
              draggable={false}
              className={
                index === 0
                  ? "pixelated absolute inset-0 h-full w-full select-none object-cover"
                  : "pixelated invisible absolute inset-0 h-full w-full select-none object-cover opacity-0"
              }
            />
          ))}
        </div>
      </div>

      {/* Outside: trackside pines rushing by, then the snow */}
      <div className="absolute bottom-0 left-0 h-[20svh]">
        <svg
          viewBox={`0 0 ${TILE * 2} ${GROUND}`}
          className="animate-pass block h-full w-auto max-w-none"
          shapeRendering="crispEdges"
        >
          {[0, TILE].map((offset) => (
            <g key={offset} transform={`translate(${offset} 0)`}>
              {PINES.map((pine) => (
                <Pine key={pine.x} {...pine} />
              ))}
            </g>
          ))}
        </svg>
      </div>
      <Snowfall density={1.15} />

      {/* The glass: sunset reflections and a soft haze so content stays readable */}
      <div className="animate-glint absolute -inset-x-[6%] inset-y-0 bg-[linear-gradient(115deg,transparent_36%,oklch(1_0_0/0.2)_42%,transparent_49%,transparent_61%,oklch(1_0_0/0.12)_65%,transparent_70%)]" />
      <div className="absolute inset-0 bg-day-snow/15" />

      {/* Inside: the wooden window frame and its lamps */}
      <div className="absolute inset-x-0 top-0 h-9 border-b-2 border-gold/70 bg-linear-to-b from-wood-deep to-wood shadow-[0_6px_18px_oklch(0.38_0.055_42/0.35)] sm:h-11" />
      <div className="absolute inset-x-0 bottom-0 h-3 border-t-2 border-gold/60 bg-linear-to-b from-wood to-wood-deep sm:h-4" />
      <div className="absolute inset-y-0 left-0 w-2 bg-linear-to-r from-wood-deep to-wood sm:w-4" />
      <div className="absolute inset-y-0 right-0 w-2 bg-linear-to-l from-wood-deep to-wood sm:w-4" />
      {["left-[4.5%]", "right-[4.5%]"].map((side, index) => (
        <div
          key={side}
          className={`absolute top-9 hidden flex-col items-center xl:flex sm:top-11 ${side}`}
        >
          <span className="h-10 w-1 bg-gold" />
          <span className="relative h-7 w-6 rounded-b-full rounded-t-md border-2 border-gold bg-cream">
            <span
              className="animate-lamp absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,oklch(0.86_0.11_82/0.6),transparent)]"
              style={{ animationDelay: `${index * 1.3}s` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

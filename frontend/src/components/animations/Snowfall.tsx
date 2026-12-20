import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

interface Flake {
  x: number;
  y: number;
  phase: number;
  layer: number;
}

// Far, mid and near layers: small slow flakes behind, large fast ones in front.
const LAYERS = [
  { size: 2, speed: 26, sway: 8, alpha: 0.6, share: 0.5, wind: 0.3 },
  { size: 4, speed: 52, sway: 14, alpha: 0.85, share: 0.34, wind: 0.65 },
  { size: 6, speed: 92, sway: 22, alpha: 1, share: 0.16, wind: 1 },
] as const;

interface SnowfallProps {
  className?: string;
  /** Multiplier on the number of flakes. */
  density?: number;
}

/** Layered square "pixel" snow on a canvas. Pauses off-screen; a still frame with reduced motion. */
export function Snowfall({ className, density = 1 }: SnowfallProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let last = 0;
    let visible = true;
    // The pointer acts as a breeze: flakes lean towards the side it is on.
    let wind = 0;
    let windTarget = 0;

    const seed = () => {
      const total = Math.round(Math.min(700, ((width * height) / 5200) * density));
      flakes = [];
      LAYERS.forEach((layer, index) => {
        const count = Math.round(total * layer.share);
        for (let i = 0; i < count; i++) {
          flakes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            phase: Math.random() * Math.PI * 2,
            layer: index,
          });
        }
      });
    };

    const draw = (time: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        const layer = LAYERS[flake.layer];
        if (!layer) continue;
        flake.y += layer.speed * dt;
        flake.x +=
          (Math.sin(time / 1400 + flake.phase) * layer.sway +
            layer.speed * 0.18 +
            wind * layer.wind) *
          dt;
        if (flake.y > height + 6) {
          flake.y = -6;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + 6) flake.x = -6;
        else if (flake.x < -6) flake.x = width + 6;
        ctx.globalAlpha = layer.alpha;
        ctx.fillRect(Math.round(flake.x), Math.round(flake.y), layer.size, layer.size);
      }
    };

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#F5F7FA";
      seed();
      if (reduce) draw(0, 0);
    };

    const tick = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      wind += (windTarget - wind) * Math.min(1, dt * 2);
      draw(time, dt);
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (reduce || frame || !visible || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    });
    viewObserver.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    const onPointer = (event: PointerEvent) => {
      windTarget = (event.clientX / window.innerWidth - 0.5) * 140;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    resize();
    start();

    return () => {
      stop();
      sizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [density]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
    />
  );
}

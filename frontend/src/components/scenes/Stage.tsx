import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

interface StageProps {
  children: ReactNode;
  /** Horizontal point of the artwork (0-1) kept in view when the frame is cropped. */
  focusX?: number;
  className?: string;
  [dataAttribute: `data-${string}`]: string | boolean;
}

/**
 * A 16:9 film frame that always covers its full-screen parent. Everything inside is placed
 * in percentages, and 1em equals 1% of the frame width, so overlays stay glued to the artwork.
 * Keep in sync with stageRect() in animations/geometry.ts.
 */
export function Stage({ children, focusX = 0.5, className, ...rest }: StageProps) {
  const style = {
    "--stage-w": "max(100vw, 177.78svh)",
    width: "var(--stage-w)",
    left: `clamp(100vw - var(--stage-w), 50vw - var(--stage-w) * ${focusX}, 0px)`,
    top: "calc(50% - var(--stage-w) * 0.28125)",
    fontSize: "calc(var(--stage-w) / 100)",
  } as CSSProperties;

  return (
    <div {...rest} className={cn("absolute aspect-video", className)} style={style}>
      {children}
    </div>
  );
}

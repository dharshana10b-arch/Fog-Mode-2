/** Scene artwork is 16:9 and always covers the viewport, like a film frame. */
export const STAGE_RATIO = 16 / 9;

/** Where the passenger's phone sits in the station artwork (fractions of the frame). */
export const STATION_PHONE = { x: 0.497, y: 0.551 } as const;

/** Horizontal point of interest kept in view on narrow screens, per scene. */
export const FOCUS = { hero: 0.74, station: STATION_PHONE.x } as const;

/** Mirrors the CSS in <Stage/> so scripts can aim the camera at a point in the artwork. */
export function stageRect(viewportW: number, viewportH: number, focusX: number) {
  const width = Math.max(viewportW, viewportH * STAGE_RATIO);
  const height = width / STAGE_RATIO;
  const left = Math.min(0, Math.max(viewportW - width, viewportW / 2 - width * focusX));
  const top = (viewportH - height) / 2;
  return { width, height, left, top };
}

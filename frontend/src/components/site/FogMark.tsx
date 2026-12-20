/** The Fog Mode mark: a pixel station lantern. Matches public/favicon.svg. */
export function FogMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true" className={className}>
      <rect x="5" y="1" width="6" height="1" fill="var(--rail)" />
      <rect x="4" y="2" width="8" height="9" fill="var(--amber)" />
      <rect x="5" y="3" width="6" height="7" fill="var(--snow)" />
      <rect x="6" y="4" width="4" height="5" fill="var(--cyan)" />
      <rect x="5" y="11" width="6" height="1" fill="var(--rail)" />
      <rect x="7" y="12" width="2" height="3" fill="var(--winter)" />
    </svg>
  );
}

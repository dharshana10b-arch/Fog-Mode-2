import type { ReactNode } from "react";

import { TrainWindow } from "@/components/animations/TrainWindow";

/**
 * The daylight world: a vintage compartment whose panoramic window stays in view while the
 * content scrolls over it. Everything inside uses the `.daylight` colour roles.
 */
export function Carriage({ children, eager = false }: { children: ReactNode; eager?: boolean }) {
  return (
    <div data-daylight className="daylight relative bg-background">
      <div className="sticky top-0 -mb-[100svh] h-svh overflow-hidden">
        <TrainWindow eager={eager} />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

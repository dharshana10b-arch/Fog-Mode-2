import { useCallback, useRef } from "react";

import { gsap } from "@/animations/gsap";
import { useJourneyTimeline } from "@/animations/useJourneyTimeline";
import { useCinematic } from "@/hooks/useCinematic";
import { cn } from "@/lib/utils";

import { HeroScene } from "./HeroScene";
import { PhoneZoom } from "./PhoneZoom";
import { StationScene } from "./StationScene";

/**
 * Scenes 1-3 as one continuous, pinned camera move. Without the cinematic mode
 * (reduced motion, low-powered devices, no JavaScript) the scenes simply stack.
 */
export function JourneyStory({ nextSectionId }: { nextSectionId: string }) {
  const pin = useRef<HTMLDivElement>(null);
  const cinematic = useCinematic();
  useJourneyTimeline(pin, cinematic);

  // "Explore the Journey" plays the whole film by scrolling for the visitor.
  const explore = useCallback(() => {
    const target = document.getElementById(nextSectionId);
    if (!target) return;
    if (!cinematic) {
      target.scrollIntoView();
      return;
    }
    gsap.to(window, {
      scrollTo: { y: target, autoKill: true },
      duration: 11,
      ease: "power1.inOut",
    });
  }, [cinematic, nextSectionId]);

  return (
    <section id="top" aria-label="The winter railway journey">
      <div ref={pin} className={cn("relative", cinematic && "h-svh overflow-hidden")}>
        <HeroScene cinematic={cinematic} onExplore={explore} />
        <StationScene cinematic={cinematic} />
        {cinematic && (
          <>
            <div
              data-fog
              aria-hidden="true"
              className="pointer-events-none invisible absolute inset-0 z-30 bg-[radial-gradient(ellipse_at_center,var(--snow),var(--winter)_60%,var(--navy)_120%)] opacity-0"
            />
            <PhoneZoom />
          </>
        )}
      </div>
    </section>
  );
}

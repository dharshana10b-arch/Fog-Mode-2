import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

import { ScrollTrigger } from "./gsap";

/**
 * Lands on the section named in the URL hash once the pinned story has taken its
 * full height. Without this, arriving from another page stops short, inside the story.
 */
export function useHashScroll() {
  const hash = useLocation({ select: (location) => location.hash });

  useEffect(() => {
    if (!hash) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        document.getElementById(hash)?.scrollIntoView({ block: "start" });
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [hash]);
}

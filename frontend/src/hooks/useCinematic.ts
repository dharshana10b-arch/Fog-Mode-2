import { useEffect, useState } from "react";

/**
 * True when the full scroll-driven film should run. False on the server, for visitors who
 * prefer reduced motion, and on very low-powered devices: they get static scenes instead.
 */
export function useCinematic() {
  const [cinematic, setCinematic] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lowPower = (navigator.hardwareConcurrency ?? 8) <= 2;
    const update = () => setCinematic(!reduce.matches && !lowPower);
    update();
    reduce.addEventListener("change", update);
    return () => reduce.removeEventListener("change", update);
  }, []);

  return cinematic;
}

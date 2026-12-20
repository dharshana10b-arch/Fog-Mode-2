import type { RefObject } from "react";

import { FOCUS, STATION_PHONE, stageRect } from "./geometry";
import { gsap, ScrollTrigger, useGSAP } from "./gsap";

/**
 * The opening story as one scroll-scrubbed camera move:
 * winter landscape -> push into the station -> zoom on the passenger's phone ->
 * the phone grows until it is the app.
 */
export function useJourneyTimeline(pin: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useGSAP(
    () => {
      const root = pin.current;
      if (!enabled || !root) return;
      const q = gsap.utils.selector(root);
      const vw = () => root.clientWidth;
      const vh = () => root.clientHeight;
      const station = () => stageRect(vw(), vh(), FOCUS.station);

      gsap.set(q("[data-station]"), { autoAlpha: 0 });
      gsap.set(q("[data-station-stage]"), {
        transformOrigin: `${STATION_PHONE.x * 100}% ${STATION_PHONE.y * 100}%`,
      });
      gsap.set(q("[data-hero-stage]"), { transformOrigin: "79% 62%" });

      const phoneStart = () => {
        const h = Math.min(vh() * 0.46, station().height * 0.4);
        return { h, w: h * 0.52 };
      };

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        // Once the screen has brightened, the floating navigation switches to its daylight look.
        onUpdate: () => {
          document.documentElement.toggleAttribute("data-dawn", tl.progress() > 0.93);
        },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "+=500%",
          pin: true,
          scrub: 0.7,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          refreshPriority: 1,
        },
      });

      tl.to(q("[data-hero-copy]"), { autoAlpha: 0, y: -70, duration: 0.9 }, 0)
        .to(q("[data-scroll-hint]"), { autoAlpha: 0, duration: 0.3 }, 0)
        // The locomotive pulls away as the camera pushes towards the station door.
        .to(q("[data-train-scroll]"), { x: () => vw() * 1.3, duration: 1.6, ease: "power1.in" }, 0)
        .to(q("[data-hero-stage]"), { scale: 1.9, duration: 2.4, ease: "power1.in" }, 0.2)
        .to(q("[data-fog]"), { autoAlpha: 1, duration: 0.9 }, 1.5)
        .to(q("[data-station]"), { autoAlpha: 1, duration: 0.7 }, 2.1)
        .fromTo(
          q("[data-station-stage]"),
          { scale: 1.35 },
          { scale: 1, duration: 1.5, ease: "power2.out" },
          2.1,
        )
        .to(q("[data-fog]"), { autoAlpha: 0, duration: 0.9 }, 2.5)
        .fromTo(
          q('[data-caption="1"]'),
          { autoAlpha: 0, y: 50 },
          { autoAlpha: 1, y: 0, duration: 0.6, ease: "power2.out" },
          3,
        )
        .to(q('[data-caption="1"]'), { autoAlpha: 0, y: -40, duration: 0.5 }, 4.3)
        .fromTo(
          q('[data-caption="2"]'),
          { autoAlpha: 0, y: 50 },
          { autoAlpha: 1, y: 0, duration: 0.6, ease: "power2.out" },
          4.7,
        )
        // Camera travels to the phone: the phone point stays under the lens while we scale.
        .to(
          q("[data-station-stage]"),
          {
            scale: 7,
            x: () => vw() / 2 - (station().left + STATION_PHONE.x * station().width),
            y: () => vh() / 2 - (station().top + STATION_PHONE.y * station().height),
            duration: 2.6,
            ease: "power2.inOut",
          },
          5.1,
        )
        .to(q('[data-caption="2"]'), { autoAlpha: 0, duration: 0.5 }, 6.2)
        .fromTo(q("[data-phone]"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 7)
        .fromTo(
          q("[data-phone]"),
          {
            width: () => phoneStart().w,
            height: () => phoneStart().h,
            borderRadius: 26,
            borderWidth: 7,
          },
          {
            width: () => vw() + 4,
            height: () => vh() + 4,
            borderRadius: 0,
            borderWidth: 0,
            duration: 1.9,
            ease: "power2.inOut",
          },
          7.4,
        )
        .fromTo(
          q("[data-phone-inner]"),
          { scale: 0.3 },
          { scale: 1, duration: 1.9, ease: "power2.inOut" },
          7.4,
        )
        .to(q("[data-station-stage]"), { filter: "blur(6px) brightness(0.6)", duration: 1 }, 7.4)
        // The app screen brightens into the daylight carriage that follows.
        .to(q("[data-phone-dawn]"), { autoAlpha: 1, duration: 0.9, ease: "power1.inOut" }, 9.5)
        .to({}, { duration: 0.5 });

      // Sections below were measured before the pin added its scroll distance.
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      return () => document.documentElement.removeAttribute("data-dawn");
    },
    { scope: pin, dependencies: [enabled], revertOnUpdate: true },
  );
}

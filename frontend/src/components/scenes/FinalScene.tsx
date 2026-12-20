import { Link } from "@tanstack/react-router";
import { useRef } from "react";

import { gsap, useGSAP } from "@/animations/gsap";
import { IMAGES } from "@/assets/images";
import { LampGlow } from "@/components/animations/LampGlow";
import { Snowfall } from "@/components/animations/Snowfall";
import { pixelButton } from "@/components/site/pixelButton";

import { Stage } from "./Stage";

/** Final scene: back in the seat by the panoramic window, the journey continuing into the sunset. */
export function FinalScene({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);

  // The camera settles back into the seat as the section scrolls in.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          "[data-finale-stage]",
          { scale: 1.22 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: ref.current,
              start: "top bottom",
              end: "bottom bottom",
              scrub: 0.6,
            },
          },
        );
        gsap.from("[data-finale-copy] > *", {
          autoAlpha: 0,
          y: 30,
          stagger: 0.12,
          duration: 0.8,
          ease: "power3.out",
          scrollTrigger: { trigger: ref.current, start: "top 45%", once: true },
        });
      });
    },
    { scope: ref },
  );

  return (
    <section ref={ref} id={id} className="relative h-svh min-h-[38rem] overflow-hidden bg-lilac">
      <Stage data-finale-stage className="origin-[50%_38%]">
        <img
          src={IMAGES.compartment}
          alt="Pixel-art train compartment with a cup of tea by a panoramic window, looking out at snowy mountains and pine forest at sunset"
          width={1792}
          height={1008}
          loading="lazy"
          className="pixelated absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
        {/* Snow falls outside the glass only */}
        <div className="absolute left-[12%] top-[4.5%] h-[70.5%] w-[76.6%] overflow-hidden">
          <Snowfall density={1.3} />
        </div>
        <LampGlow x={4.2} y={19} size={16} />
        <LampGlow x={95.6} y={19} size={16} delay={1.4} />
      </Stage>

      <div
        data-finale-copy
        className="absolute inset-x-0 top-0 flex flex-col items-center px-6 pt-[max(7rem,19svh)] text-center"
      >
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-[9svh] -z-10 h-[52svh] w-[min(64rem,96vw)] -translate-x-1/2 bg-[radial-gradient(closest-side,oklch(1_0_0/0.72),transparent)]"
        />
        <h2 className="text-glow-day max-w-4xl text-balance font-pixel text-3xl leading-tight text-foreground sm:text-5xl lg:text-6xl">
          Your Journey Doesn't Have to End With a Missed Connection.
        </h2>
        <p className="text-glow-day mt-5 font-pixel text-xl text-link sm:text-2xl">
          Fog Mode. A smarter, calmer way to stay connected.
        </p>
        <Link to="/simulation" className={pixelButton({ className: "mt-8 min-h-11" })}>
          Open the Tech Lab
        </Link>
      </div>
    </section>
  );
}

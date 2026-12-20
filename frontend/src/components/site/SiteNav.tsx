import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import { FogMark } from "./FogMark";

const LINKS = [
  { label: "Home", hash: "top" },
  { label: "My Journey", to: "/journey" },
  { label: "How It Works", hash: "how-it-works" },
  { label: "Tech Lab", to: "/simulation" },
] as const;

const linkClass =
  "inline-flex min-h-11 items-center rounded-full px-3 py-1.5 text-sm font-medium text-foreground/85 transition-colors hover:bg-accent/20 hover:text-link focus-visible:outline-2 focus-visible:outline-link";

/**
 * Floating navigation, centred near the top of every page. It wears the night colours over
 * the opening story and the daylight colours once a `[data-daylight]` area is behind it.
 */
export function SiteNav({ initialTone = "night" }: { initialTone?: "night" | "day" }) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(initialTone === "day");

  useEffect(() => {
    const areas = document.querySelectorAll("[data-daylight]");
    if (areas.length === 0) return;
    const behind = new Set<Element>();
    // A thin band where the bar sits: whatever crosses it is what the bar floats over.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) behind.add(entry.target);
          else behind.delete(entry.target);
        }
        setDay(behind.size > 0);
      },
      { rootMargin: "-48px 0px -90% 0px" },
    );
    areas.forEach((area) => observer.observe(area));
    return () => observer.disconnect();
  }, []);
  const close = () => setOpen(false);

  const items = LINKS.map((link) =>
    "to" in link ? (
      <Link
        key={link.label}
        to={link.to}
        onClick={close}
        className={linkClass}
        activeProps={{ className: "bg-accent/20 text-link" }}
      >
        {link.label}
      </Link>
    ) : (
      <Link key={link.label} to="/" hash={link.hash} onClick={close} className={linkClass}>
        {link.label}
      </Link>
    ),
  );

  return (
    <header
      data-site-nav
      className={cn(
        "pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4",
        day && "daylight",
      )}
    >
      <nav
        aria-label="Main"
        className="glass pointer-events-auto transition-colors duration-300 w-full max-w-fit rounded-3xl px-3 py-2 lg:rounded-full"
      >
        <div className="flex items-center gap-2">
          <Link
            to="/"
            hash="top"
            onClick={close}
            className="flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 font-pixel text-lg text-foreground"
          >
            <FogMark className="h-7 w-7" />
            Fog Mode
          </Link>
          <div className="hidden items-center gap-0.5 lg:flex">{items}</div>
          <button
            type="button"
            className="ml-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 text-foreground hover:bg-accent/20 lg:hidden"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        <div className={cn("flex-col gap-1 pb-1 pt-2 lg:hidden", open ? "flex" : "hidden")}>
          {items}
        </div>
      </nav>
      <nav
        aria-label="Quick tabs"
        className="glass pointer-events-auto fixed inset-x-3 bottom-3 z-50 grid grid-cols-3 gap-1 rounded-3xl p-1.5 lg:hidden"
      >
        <Link
          to="/"
          hash="top"
          className="inline-flex min-h-11 items-center justify-center rounded-2xl py-2.5 text-center text-sm font-medium text-foreground"
          activeProps={{ className: "bg-accent/20 text-link" }}
          activeOptions={{ exact: true }}
        >
          Home
        </Link>
        <Link
          to="/journey"
          className="inline-flex min-h-11 items-center justify-center rounded-2xl py-2.5 text-center text-sm font-bold text-foreground"
          activeProps={{ className: "bg-accent/20 text-link" }}
        >
          My Journey
        </Link>
        <Link
          to="/simulation"
          className="inline-flex min-h-11 items-center justify-center rounded-2xl py-2.5 text-center text-sm font-medium text-foreground"
          activeProps={{ className: "bg-accent/20 text-link" }}
        >
          Tech Lab
        </Link>
      </nav>
    </header>
  );
}

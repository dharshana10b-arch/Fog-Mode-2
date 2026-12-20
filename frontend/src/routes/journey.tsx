import { createFileRoute } from "@tanstack/react-router";

import { PassengerView } from "@/components/passenger/PassengerView";
import { Carriage } from "@/components/site/Carriage";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteNav } from "@/components/site/SiteNav";

const TITLE = "My Journey — Fog Mode";
const DESCRIPTION =
  "See at a glance whether your train is late and whether you can still make your connection.";

export const Route = createFileRoute("/journey")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JourneyPage,
});

function JourneyPage() {
  return (
    <>
      <SiteNav initialTone="day" />
      <Carriage eager>
        <main className="relative px-4 pb-28 pt-28 sm:px-6">
          <div className="relative mx-auto flex max-w-3xl flex-col gap-5">
            <h1 className="font-pixel text-4xl text-foreground sm:text-5xl">My journey</h1>
            <PassengerView />
          </div>
        </main>
        <SiteFooter />
      </Carriage>
    </>
  );
}

import { createFileRoute } from "@tanstack/react-router";

import { useHashScroll } from "@/animations/useHashScroll";
import { AlertsScene } from "@/components/scenes/AlertsScene";
import { DashboardScene } from "@/components/scenes/DashboardScene";
import { EvaluationScene } from "@/components/scenes/EvaluationScene";
import { FeaturesScene } from "@/components/scenes/FeaturesScene";
import { FinalScene } from "@/components/scenes/FinalScene";
import { IntelligenceScene } from "@/components/scenes/IntelligenceScene";
import { JourneyStory } from "@/components/scenes/JourneyStory";
import { RecoveryScene } from "@/components/scenes/RecoveryScene";
import { Carriage } from "@/components/site/Carriage";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteNav } from "@/components/site/SiteNav";

const TITLE = "Fog Mode — Every Journey Deserves a Safe Connection";
const DESCRIPTION =
  "Fog Mode is intelligent railway connection protection that keeps passengers informed when delays, uncertainty and fog threaten their journey.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/** The animated landing page: one scroll story from the winter world to the app. */
function Index() {
  useHashScroll();
  return (
    <>
      <SiteNav />
      <main>
        <JourneyStory nextSectionId="dashboard" />
        <Carriage>
          <DashboardScene id="dashboard" />
          <FeaturesScene id="features" />
          <AlertsScene id="alerts" />
          <RecoveryScene id="recovery" />
          <IntelligenceScene id="how-it-works" />
          <EvaluationScene id="technology" />
          <FinalScene id="about" />
          <SiteFooter />
        </Carriage>
      </main>
    </>
  );
}

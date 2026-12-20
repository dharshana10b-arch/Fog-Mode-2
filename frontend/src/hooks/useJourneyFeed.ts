import { useQuery } from "@tanstack/react-query";

import { loadJourneyFeed } from "@/services/adapters";
import { useApiBaseUrl, useDataMode } from "@/services/config";
import { useLiveSession } from "@/services/liveSession";

/** Journey snapshots for the dashboard, with loading and error states. */
export function useJourneyFeed() {
  const mode = useDataMode();
  const baseUrl = useApiBaseUrl();
  const { settings } = useLiveSession();
  const live = mode === "live";
  return useQuery({
    queryKey: ["journey-feed", mode, live ? baseUrl : "", live ? settings : null],
    queryFn: () => loadJourneyFeed(mode, live ? settings : null),
    staleTime: Infinity,
    retry: false,
  });
}

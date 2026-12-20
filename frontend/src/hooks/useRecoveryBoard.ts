import { useQuery } from "@tanstack/react-query";

import { loadRecoveryBoard, mockRecoveryBoard } from "@/services/adapters";
import { useApiBaseUrl } from "@/services/config";
import { useLiveSession } from "@/services/liveSession";
import type { JourneySnapshot } from "@/types/fogmode";

/**
 * Alternative services for one moment of a journey. Mock journeys carry their own list;
 * a backend journey asks the recovery endpoint once both stations are known.
 */
export function useRecoveryBoard(snapshot: JourneySnapshot | undefined) {
  const baseUrl = useApiBaseUrl();
  const { stations } = useLiveSession();
  const query = snapshot?.recoveryQuery;
  const needsStations = Boolean(query) && (!stations.current || !stations.destination);

  const result = useQuery({
    queryKey: ["recovery", baseUrl, query, stations],
    queryFn: () => loadRecoveryBoard(query!, stations),
    enabled: Boolean(query) && !needsStations,
    staleTime: Infinity,
    retry: false,
  });

  if (!query) {
    return {
      live: false,
      needsStations: false,
      isPending: false,
      error: null,
      board: mockRecoveryBoard(snapshot?.recovery ?? []),
      retry: () => {},
    };
  }
  return {
    live: true,
    needsStations,
    isPending: !needsStations && result.isPending,
    error: result.error,
    board: result.data,
    retry: () => void result.refetch(),
  };
}

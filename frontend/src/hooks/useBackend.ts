import { useMutation, useQuery } from "@tanstack/react-query";

import { loadEvaluation, loadHealth, loadScenarios } from "@/services/adapters";
import { useApiBaseUrl } from "@/services/config";

export type ConnectionState = "not-set" | "checking" | "connected" | "unreachable";

/** Asks the backend's health endpoint whether it is there, and keeps asking every 30 seconds. */
export function useBackendHealth() {
  const baseUrl = useApiBaseUrl();
  const query = useQuery({
    queryKey: ["backend-health", baseUrl],
    queryFn: loadHealth,
    enabled: baseUrl !== "",
    refetchInterval: 30_000,
    retry: false,
  });
  const state: ConnectionState =
    baseUrl === ""
      ? "not-set"
      : query.isPending
        ? "checking"
        : query.isError
          ? "unreachable"
          : "connected";
  return { state, health: query.data, error: query.error, recheck: query.refetch };
}

/** The scenarios the backend offers. */
export function useScenarios(enabled: boolean) {
  const baseUrl = useApiBaseUrl();
  return useQuery({
    queryKey: ["scenarios", baseUrl],
    queryFn: loadScenarios,
    enabled: enabled && baseUrl !== "",
    staleTime: Infinity,
    retry: false,
  });
}

/** Runs the backend evaluation of Fog Mode against both baselines. */
export function useEvaluation() {
  return useMutation({ mutationFn: loadEvaluation });
}

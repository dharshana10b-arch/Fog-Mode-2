import { useCallback, useState } from "react";
import { fetchRecoveryOptions } from "../services/api";
import type {
  RecoveryOptionsRequest,
  RecoveryOptionsResponse,
} from "../types/api";

export function useRecovery() {
  const [recovery, setRecovery] = useState<RecoveryOptionsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadRecoveryOptions = useCallback(
    async (request: RecoveryOptionsRequest) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchRecoveryOptions(request);
        setRecovery(result);
        return result;
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to load recovery options"
        );
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const clearRecovery = useCallback(() => {
    setRecovery(null);
    setError(null);
  }, []);

  return { recovery, loading, error, loadRecoveryOptions, clearRecovery };
}

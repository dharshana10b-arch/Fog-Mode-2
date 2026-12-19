import { useCallback, useEffect, useState } from "react";
import { fetchHealthStatus } from "../services/api";
import type { HealthStatus } from "../types/api";

export function useHealth() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchHealthStatus();
      setHealth(data);
      setError(null);
    } catch (err: unknown) {
      setHealth(null);
      setError(err instanceof Error ? err.message : "Backend health check failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { health, loading, error, refresh };
}

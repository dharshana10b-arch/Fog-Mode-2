import { useCallback, useState } from "react";
import { runEvaluation } from "../services/api";
import type { EvaluationRunRequest, EvaluationRunResponse } from "../types/api";

export function useEvaluation() {
  const [evaluation, setEvaluation] = useState<EvaluationRunResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const executeEvaluation = useCallback(
    async (request: EvaluationRunRequest = {}) => {
      setLoading(true);
      setError(null);
      try {
        const result = await runEvaluation(request);
        setEvaluation(result);
        return result;
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to execute evaluation"
        );
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { evaluation, loading, error, executeEvaluation };
}

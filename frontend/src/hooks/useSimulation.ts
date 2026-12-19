import { useCallback, useEffect, useRef, useState } from "react";
import { fetchSimulationScenarios, runSimulation } from "../services/api";
import type {
  ScenarioSummary,
  SimulationRunRequest,
  SimulationRunResponse,
} from "../types/api";

export function useSimulation() {
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [scenariosLoading, setScenariosLoading] = useState<boolean>(true);
  const [scenariosError, setScenariosError] = useState<string | null>(null);

  const [simulation, setSimulation] = useState<SimulationRunResponse | null>(null);
  const [running, setRunning] = useState<boolean>(false);
  const [runError, setRunError] = useState<string | null>(null);

  const [cursorIndex, setCursorIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const loadScenarios = useCallback(async () => {
    setScenariosLoading(true);
    try {
      const list = await fetchSimulationScenarios();
      setScenarios(list);
      setScenariosError(null);
    } catch (err: unknown) {
      setScenariosError(
        err instanceof Error ? err.message : "Unable to load simulated scenarios"
      );
    } finally {
      setScenariosLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios]);

  useEffect(() => {
    if (!isPlaying || !simulation || simulation.evaluations.length === 0) {
      return;
    }
    timerRef.current = window.setInterval(() => {
      setCursorIndex((prev) => {
        if (prev >= simulation.evaluations.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, [isPlaying, simulation]);

  const executeSimulation = useCallback(
    async (request: SimulationRunRequest, startReplay = false) => {
      setRunning(true);
      setRunError(null);
      setIsPlaying(false);
      try {
        const result = await runSimulation(request);
        setSimulation(result);
        const lastIdx = Math.max(0, result.evaluations.length - 1);
        setCursorIndex(startReplay ? 0 : lastIdx);
        if (startReplay && result.evaluations.length > 1) {
          setIsPlaying(true);
        }
        return result;
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "Failed to run simulation";
        setRunError(msg);
        return null;
      } finally {
        setRunning(false);
      }
    },
    []
  );

  const startReplay = useCallback(() => {
    if (!simulation || simulation.evaluations.length === 0) return;
    setCursorIndex(0);
    setIsPlaying(true);
  }, [simulation]);

  const pauseReplay = useCallback(() => {
    setIsPlaying(false);
  }, []);

  return {
    scenarios,
    scenariosLoading,
    scenariosError,
    reloadScenarios: loadScenarios,
    simulation,
    running,
    runError,
    cursorIndex,
    setCursorIndex,
    isPlaying,
    startReplay,
    pauseReplay,
    executeSimulation,
  };
}

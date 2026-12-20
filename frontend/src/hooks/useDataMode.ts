import { setDataMode, useDataMode as useDataModeValue, type DataMode } from "@/services/config";

/** The current data source (mock or live backend) and a way to switch it. */
export function useDataMode(): [DataMode, (mode: DataMode) => void] {
  return [useDataModeValue(), setDataMode];
}

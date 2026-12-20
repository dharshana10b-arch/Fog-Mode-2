import { useBackendHealth, type ConnectionState } from "@/hooks/useBackend";

const LABEL: Record<ConnectionState, string> = {
  "not-set": "No address set",
  checking: "Checking…",
  connected: "Connected",
  unreachable: "Not reachable",
};

const STYLE: Record<ConnectionState, string> = {
  "not-set": "border-border text-muted-foreground",
  checking: "border-border text-muted-foreground",
  connected: "border-risk-safe/60 text-risk-safe",
  unreachable: "border-risk-critical/60 text-risk-critical",
};

/** Whether the backend's health endpoint is answering right now. */
export function ConnectionStatus() {
  const { state, health } = useBackendHealth();
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-sans text-xs ${STYLE[state]}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABEL[state]}
      {state === "connected" && health ? ` · ${health.service}` : ""}
    </span>
  );
}

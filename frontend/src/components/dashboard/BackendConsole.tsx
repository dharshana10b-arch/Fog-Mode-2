import { PlugZap, Send } from "lucide-react";
import { useState, type FormEvent } from "react";

import { pixelButton } from "@/components/site/pixelButton";
import { SimulatedBadge } from "@/components/site/SimulatedBadge";
import { useEndpointCall } from "@/hooks/useEndpointCall";
import { setApiBaseUrl, useApiBaseUrl } from "@/services/config";
import { ENDPOINTS, type Endpoint } from "@/services/fogmodeApi";

import { ConnectionStatus } from "./ConnectionStatus";
import { EndpointResult } from "./EndpointResult";

function EndpointCard({ endpoint, connected }: { endpoint: Endpoint; connected: boolean }) {
  const call = useEndpointCall(endpoint.id);
  const [body, setBody] = useState<string>(endpoint.sampleBody || "{}");
  const [bodyError, setBodyError] = useState("");
  const isPost = endpoint.method === "POST";

  const send = () => {
    setBodyError("");
    if (!isPost) {
      call.mutate(undefined);
      return;
    }
    try {
      call.mutate(JSON.parse(body) as unknown);
    } catch {
      setBodyError("The request body is not valid JSON.");
    }
  };

  return (
    <article className="pixel-panel flex min-w-0 flex-col gap-3 p-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <p className="font-pixel text-lg text-foreground">{endpoint.label}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">
            <span className={isPost ? "text-highlight" : "text-link"}>{endpoint.method}</span>{" "}
            {endpoint.path}
          </p>
        </div>
        <button
          type="button"
          onClick={send}
          disabled={!connected || call.isPending}
          className={pixelButton({ variant: "cyan", className: "px-3 py-1.5 text-sm" })}
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" /> Send
        </button>
      </header>
      {isPost && (
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Request body (JSON, as your backend expects it)
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={3}
            spellCheck={false}
            className="rounded-lg border-2 border-input bg-background p-2 font-mono text-sm text-foreground focus-visible:outline-2 focus-visible:outline-link"
          />
          {bodyError && <span className="text-risk-critical">{bodyError}</span>}
        </label>
      )}
      <EndpointResult
        isPending={call.isPending}
        error={call.error}
        data={call.data}
        hasRun={call.isSuccess}
        idleText={connected ? "Not sent yet." : "Connect the backend above to use this endpoint."}
      />
    </article>
  );
}

/** Talks to the existing FastAPI endpoints and shows exactly what they answer. */
export function BackendConsole() {
  const baseUrl = useApiBaseUrl();
  const [draft, setDraft] = useState<string | null>(null);
  const connected = baseUrl !== "";

  const save = (event: FormEvent) => {
    event.preventDefault();
    setApiBaseUrl(draft ?? baseUrl);
    setDraft(null);
  };

  const isDev = import.meta.env.DEV;
  return (
    <div className="flex flex-col gap-4">
      {isDev && (
        <form
          onSubmit={save}
          className="pixel-panel grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end"
        >
          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-muted-foreground">
            <span className="flex flex-wrap items-center gap-2 font-pixel text-lg text-foreground">
              <PlugZap className="h-4 w-4 text-link" aria-hidden="true" />
              Backend address
              <ConnectionStatus />
            </span>
            <input
              type="url"
              inputMode="url"
              placeholder="http://127.0.0.1:8000"
              value={draft ?? baseUrl}
              onChange={(event) => setDraft(event.target.value)}
              className="rounded-lg border-2 border-input bg-background px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-link"
            />
            <span className="text-xs text-muted-foreground">
              Saved in this browser only. The default comes from VITE_FOGMODE_API_BASE_URL.
            </span>
          </label>
          <button type="submit" className={pixelButton({ className: "py-2" })}>
            Save address
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SimulatedBadge>Simulation backend</SimulatedBadge>
        <p className="text-sm text-muted-foreground">
          Answers are shown exactly as the backend sends them. They describe simulated journeys, not
          live railway operations.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {ENDPOINTS.map((endpoint) => (
          <EndpointCard key={endpoint.id} endpoint={endpoint} connected={connected} />
        ))}
      </div>
    </div>
  );
}

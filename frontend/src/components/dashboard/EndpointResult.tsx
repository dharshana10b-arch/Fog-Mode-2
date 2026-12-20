import { AlertTriangle, Loader2 } from "lucide-react";

import { JsonTree } from "./JsonTree";

interface EndpointResultProps {
  isPending: boolean;
  error: unknown;
  data: unknown;
  hasRun: boolean;
  idleText: string;
}

/** Loading, error, empty and success states for one backend call. */
export function EndpointResult({ isPending, error, data, hasRun, idleText }: EndpointResultProps) {
  if (isPending) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Waiting for the backend…
      </p>
    );
  }
  if (error) {
    return (
      <p role="alert" className="flex gap-2 text-sm text-risk-critical">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {error instanceof Error ? error.message : "Something went wrong."}
      </p>
    );
  }
  if (!hasRun) {
    return <p className="text-sm text-muted-foreground">{idleText}</p>;
  }
  const empty =
    data === null ||
    data === undefined ||
    (typeof data === "object" && Object.keys(data).length === 0);
  if (empty) {
    return <p className="text-sm text-muted-foreground">The backend answered with no data.</p>;
  }
  return (
    <div className="max-h-96 overflow-auto rounded-lg bg-background p-3">
      <JsonTree value={data} />
    </div>
  );
}

/**
 * Shows any backend answer as a readable outline. Used while the response shapes are
 * unknown, so nothing about the backend has to be assumed.
 */
export function JsonTree({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground">—</span>;
  }
  if (typeof value !== "object") {
    const tone =
      typeof value === "number"
        ? "text-highlight"
        : typeof value === "boolean"
          ? "text-link"
          : "text-foreground";
    return <span className={`break-words font-medium ${tone}`}>{String(value)}</span>;
  }
  const entries: [string, unknown][] = Array.isArray(value)
    ? value.map((item, index) => [`#${index + 1}`, item])
    : Object.entries(value);
  if (entries.length === 0) {
    return <span className="text-muted-foreground">Empty</span>;
  }
  if (depth > 6) {
    return <span className="text-muted-foreground">…</span>;
  }
  return (
    <dl
      className={
        depth === 0
          ? "flex flex-col gap-1.5"
          : "mt-1 flex flex-col gap-1.5 border-l-2 border-border pl-3"
      }
    >
      {entries.map(([key, item]) => (
        <div key={key} className="min-w-0 text-sm">
          <dt className="inline text-xs uppercase tracking-wider text-muted-foreground">
            {key.replace(/_/g, " ")}:{" "}
          </dt>
          <dd className="inline">
            <JsonTree value={item} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Pretty JSON in monospace. */
export function JsonView({ value, className = "" }: { value: unknown; className?: string }) {
  return (
    <pre className={`data overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border bg-background p-3 text-[12px] leading-relaxed ${className}`}>
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

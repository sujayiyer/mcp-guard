import { Playground } from "@/components/Playground";

export default function PlaygroundPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div>
        <p className="label">playground</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Agent playground</h1>
        <p className="mt-1 text-sm text-muted-foreground">Every call goes through the real MCPGuard pipeline as client <span className="data">playground</span>.</p>
      </div>
      <Playground />
    </div>
  );
}

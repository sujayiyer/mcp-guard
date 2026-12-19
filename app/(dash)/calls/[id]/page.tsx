import { Suspense } from "react";
import { CallTrace } from "@/components/CallTrace";

export default function CallTracePage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-4xl text-sm text-muted-foreground">Loading…</p>}>
      <CallTrace />
    </Suspense>
  );
}

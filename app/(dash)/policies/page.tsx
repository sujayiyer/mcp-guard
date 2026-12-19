import { PolicyEditor } from "@/components/PolicyEditor";

export default function PoliciesPage() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <div>
        <p className="label">policies</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Policy rules</h1>
        <p className="mt-1 text-sm text-muted-foreground">First matching rule wins. No match = deny. Invalid YAML is never saved.</p>
      </div>
      <PolicyEditor />
    </div>
  );
}

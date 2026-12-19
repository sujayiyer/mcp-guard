import { Activity, FlaskConical, KeyRound, Network, ScrollText, Server, ShieldCheck, type LucideIcon } from "lucide-react";

export const NAV: { href: string; label: string; key: string; icon: LucideIcon; hint: string }[] = [
  { href: "/", label: "Overview", key: "1", icon: Activity, hint: "Live traffic and decisions" },
  { href: "/topology", label: "Topology", key: "2", icon: Network, hint: "Who calls what" },
  { href: "/approvals", label: "Approvals", key: "3", icon: ShieldCheck, hint: "Human-in-the-loop inbox" },
  { href: "/policies", label: "Policies", key: "4", icon: ScrollText, hint: "Rules and dry runs" },
  { href: "/servers", label: "Servers", key: "5", icon: Server, hint: "Tool scans and quarantine" },
  { href: "/keys", label: "API keys", key: "6", icon: KeyRound, hint: "Client credentials" },
  { href: "/playground", label: "Playground", key: "7", icon: FlaskConical, hint: "Try an agent" },
];

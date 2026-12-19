import type { Approval } from "@/lib/gateway/approvals";
import type { CallEvent } from "@/lib/gateway/log";
import type { Stats } from "@/lib/gateway/stats";

export type Overview = { stats: Stats; events: CallEvent[]; pending: Approval[] };
export type ServerInfo = {
  id: string;
  name: string;
  enabled: boolean;
  tools: { name: string; description?: string; annotations?: Record<string, unknown> }[];
};

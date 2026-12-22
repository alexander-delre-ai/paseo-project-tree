export type CheckState = "passed" | "failed" | "running";

export interface PrFields {
  number?: number;
  state?: string;
  isMerged?: boolean;
  checks?: readonly { status: string }[];
  checksStatus?: "none" | "pending" | "success" | "failure";
}

// Mirrors the default sidebar: any failure wins, then all finished passes, else running.
// skipped and cancelled count as finished, unknown statuses as pending.
export function checkState(pr: PrFields): CheckState | null {
  const checks = pr.checks ?? [];
  if (checks.length) {
    if (checks.some((c) => c.status === "failure")) return "failed";
    return checks.every((c) => c.status !== "pending" && isKnown(c.status)) ? "passed" : "running";
  }
  if (pr.checksStatus === "failure") return "failed";
  if (pr.checksStatus === "success") return "passed";
  if (pr.checksStatus === "pending") return "running";
  return null;
}

function isKnown(status: string) {
  return ["success", "failure", "skipped", "cancelled"].includes(status);
}

export function timeAgo(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (Number.isNaN(minutes)) return null;
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (60 * 24))}d`;
}

export type PrState = "open" | "merged" | "closed";

export function prState(pr: PrFields): PrState {
  if (pr.isMerged) return "merged";
  return pr.state?.toLowerCase() === "closed" ? "closed" : "open";
}

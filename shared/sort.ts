// Mirrors the stock sidebar's sorts. Manual is left out: its order lives in app state plugins cannot read.
export const SORTS = {
  created: "Created",
  lastPrompt: "Last prompt",
  status: "Status",
  statusChange: "Status change",
} as const;
export type Sort = keyof typeof SORTS;

export interface Sortable {
  createdAt: string | null;
  lastPromptAt: string | null;
  indicator: string;
  statusEnteredAt: string | null;
  ref: { key: string };
}

const STATUS_ORDER = ["needs_input", "failed", "attention", "running", "waiting", "done"];

const time = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0);
const rank = (indicator: string) => {
  const i = STATUS_ORDER.indexOf(indicator);
  return i === -1 ? STATUS_ORDER.length : i;
};

export function compareWorkspaces(sort: Sort, a: Sortable, b: Sortable): number {
  let diff = 0;
  if (sort === "created") diff = time(b.createdAt) - time(a.createdAt);
  if (sort === "lastPrompt")
    diff = time(b.lastPromptAt ?? b.createdAt) - time(a.lastPromptAt ?? a.createdAt);
  if (sort === "status") diff = rank(a.indicator) - rank(b.indicator);
  if (sort === "status" || sort === "statusChange")
    diff ||= time(b.statusEnteredAt) - time(a.statusEnteredAt);
  // Newest first, missing times last; the key keeps ties stable.
  return diff || a.ref.key.localeCompare(b.ref.key);
}

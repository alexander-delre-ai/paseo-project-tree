export interface Filter {
  projects: readonly string[];
  labels: readonly string[];
  unlabelled: boolean;
  showBackground: boolean;
}

export interface Filterable {
  background: boolean;
  project: { key: string } | null;
  labels: readonly string[];
}

export const labelFilterActive = (f: Filter) => f.labels.length > 0 || f.unlabelled;
export const filterActive = (f: Filter) => f.projects.length > 0 || labelFilterActive(f);

// Stock rules: hide background unless shown; projects are an allowlist; a workspace matches the
// label filter when it has any selected label, or has none and "Unlabelled" is selected.
export function matchesFilter(ws: Filterable, f: Filter): boolean {
  if (ws.background && !f.showBackground) return false;
  if (f.projects.length && !(ws.project && f.projects.includes(ws.project.key))) return false;
  if (!labelFilterActive(f)) return true;
  return ws.labels.length ? ws.labels.some((label) => f.labels.includes(label)) : f.unlabelled;
}

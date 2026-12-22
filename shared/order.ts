// Groups the user has placed come first, in their saved order; new groups follow in sort order.
export function orderGroups(names: readonly string[], saved: readonly string[]): string[] {
  const rank = (name: string) => {
    const i = saved.indexOf(name);
    return i === -1 ? saved.length : i;
  };
  return names.map((name, i) => ({ name, i })).sort((a, b) => rank(a.name) - rank(b.name) || a.i - b.i).map((x) => x.name);
}

// Moves `moved` before `before`, or to the end when `before` is null.
export function moveGroup(shown: readonly string[], moved: string, before: string | null): string[] {
  const rest = shown.filter((name) => name !== moved);
  const at = before === null ? -1 : rest.indexOf(before);
  return at === -1 ? [...rest, moved] : [...rest.slice(0, at), moved, ...rest.slice(at)];
}

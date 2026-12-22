import { useSettings } from "@getpaseo/plugin/client";
import { useCallback } from "react";
import { pinKey, pins } from "../shared/stacks";

// Pinned groups, shared through the host. Workspace pins use Paseo's own pinnedAt instead.
export function useGroupPins() {
  const settings = useSettings(pins);
  const groups = settings.status === "ready" ? settings.values.groups : [];
  const order = settings.status === "ready" ? settings.values.order : {};
  const isPinned = useCallback(
    (projectId: string, group: string) => groups.includes(pinKey(projectId, group)),
    [groups],
  );
  const write = useCallback(
    (patch: { groups?: string[]; order?: Record<string, string[]> }) => {
      if (settings.status === "ready") void settings.save({ ...settings.values, ...patch }, settings.revision);
    },
    [settings],
  );
  const orderFor = useCallback((projectId: string) => order[projectId] ?? [], [order]);
  const setOrder = useCallback(
    (projectId: string, names: string[]) => write({ order: { ...order, [projectId]: names } }),
    [order, write],
  );
  const setPinned = useCallback(
    (projectId: string, group: string, pinned: boolean) => {
      const key = pinKey(projectId, group);
      const rest = groups.filter((item) => item !== key);
      write({ groups: pinned ? [...rest, key] : rest });
    },
    [groups, write],
  );
  // Keeps a group's pin and its place in the order when it is renamed, in one save.
  const rename = useCallback(
    (projectId: string, from: string, to: string) => {
      const key = pinKey(projectId, from);
      const target = pinKey(projectId, to);
      const saved = order[projectId] ?? [];
      write({
        groups: groups.includes(key)
          ? [...groups.filter((item) => item !== key && item !== target), target]
          : groups,
        order: saved.includes(from)
          ? { ...order, [projectId]: saved.filter((n) => n !== to).map((n) => (n === from ? to : n)) }
          : order,
      });
    },
    [groups, order, write],
  );
  return { groups, isPinned, setPinned, rename, orderFor, setOrder, error: settings.saveError };
}

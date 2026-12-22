import { usePaseo, useWorkspace, type PluginSidebarViewProps, type WorkspaceRef } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { Menu, type MenuItem } from "./menu";
import { STACK_KEY, stackOf } from "../shared/stacks";
import type { useGroupPins } from "./pins";

// The stock row menu, in stock order, plus a Group page. Mark as read is missing: plugins have
// no read-state API.
export function WorkspaceContextMenu({
  reference,
  theme,
  groups,
  labels,
  pins,
  close,
  rename,
  select,
  newGroup,
}: {
  reference: WorkspaceRef;
  theme: PluginSidebarViewProps["theme"];
  groups: readonly string[];
  labels: readonly string[];
  pins: ReturnType<typeof useGroupPins>;
  close: () => void;
  rename: () => void;
  select: () => void;
  newGroup: () => void;
}) {
  const paseo = usePaseo();
  const toast = useToast();
  const ws = useWorkspace(reference, (item) => ({
    directory: item.directory,
    branch: item.branch,
    pinned: item.pinnedAt !== null,
    projectId: item.project?.id ?? "",
    labels: item.labels.join("\n"),
    group: stackOf(item.metadata),
  }));
  if (!ws) return null;
  const handle = paseo.workspaces.ref(reference);
  const own = ws.labels ? ws.labels.split("\n") : [];
  // Close first so the menu never lingers; report failures as a toast.
  const run = (label: string, action: () => unknown) => () => {
    close();
    Promise.resolve()
      .then(action)
      .catch((error: unknown) => toast.error(`${label} failed: ${error instanceof Error ? error.message : String(error)}`));
  };
  const group = ws.group;
  const groupPinned = group ? pins.isPinned(ws.projectId, group) : false;

  const items: MenuItem[] = [
    { kind: "action", label: "Copy path", icon: "Copy", onPress: run("Copy path", () => copyText(ws.directory)) },
    ...(ws.branch
      ? [{ kind: "action", label: "Copy branch name", icon: "Copy", onPress: run("Copy branch name", () => copyText(ws.branch!)) } as MenuItem]
      : []),
    { kind: "action", label: "Rename workspace", icon: "Pencil", onPress: () => (close(), rename()) },
    // Grouped workspaces travel with their group, so they pin the group instead.
    group
      ? {
          kind: "action",
          label: groupPinned ? "Unpin group" : "Pin group to top",
          icon: groupPinned ? "PinOff" : "Pin",
          onPress: run("Pin", () => pins.setPinned(ws.projectId, group, !groupPinned)),
        }
      : {
          kind: "action",
          label: ws.pinned ? "Unpin" : "Pin to top",
          icon: ws.pinned ? "PinOff" : "Pin",
          onPress: run("Pin", () => handle.setPinned(!ws.pinned)),
        },
    {
      kind: "page",
      label: "Labels",
      page: () =>
        labels.length
          ? labels.map(
              (label): MenuItem => ({
                kind: "check",
                label,
                checked: own.includes(label),
                onPress: run("Label", () => handle.setLabel(label, { assigned: !own.includes(label) })),
              }),
            )
          : [{ kind: "note", label: "No labels yet. Create labels in the default sidebar." }],
    },
    {
      kind: "page",
      label: "Group",
      value: group ?? undefined,
      page: () => [
        ...groups
          .filter((name) => name !== group)
          .map(
            (name): MenuItem => ({
              kind: "action",
              label: `Move to ${name}`,
              icon: "Layers",
              onPress: run("Move", () => handle.setMetadata({ [STACK_KEY]: name })),
            }),
          ),
        { kind: "action", label: "New group…", icon: "Plus", onPress: () => (close(), newGroup()) },
        ...(group
          ? [
              {
                kind: "action",
                label: `Remove from ${group}`,
                icon: "X",
                onPress: run("Move", () => handle.setMetadata({ [STACK_KEY]: null })),
              } as MenuItem,
            ]
          : []),
      ],
    },
    { kind: "action", label: "Select", icon: "SquareCheck", onPress: () => (close(), select()) },
    { kind: "action", label: "Archive", icon: "Archive", danger: true, onPress: run("Archive", () => handle.archive()) },
  ];
  return <Menu theme={theme} root={() => items} />;
}

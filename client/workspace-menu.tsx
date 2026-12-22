import { usePaseo, useWorkspace, type PluginSidebarViewProps, type WorkspaceRef } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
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
      page: () => [
        {
          kind: "content",
          content: <NewLabel reference={reference} theme={theme} close={close} />,
        },
        ...labels.map(
          (label): MenuItem => ({
            kind: "check",
            label,
            checked: own.includes(label),
            onPress: run("Label", () => handle.setLabel(label, { assigned: !own.includes(label) })),
          }),
        ),
      ],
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

function NewLabel({
  reference,
  theme,
  close,
}: {
  reference: WorkspaceRef;
  theme: PluginSidebarViewProps["theme"];
  close: () => void;
}) {
  const paseo = usePaseo();
  const [name, setName] = useState("");
  const add = useMutation({
    mutationFn: (label: string) => paseo.workspaces.ref(reference).setLabel(label, { assigned: true }),
  });
  const label = name.trim();
  const disabled = !label || add.isPending;
  const submit = () => {
    if (!disabled) add.mutate(label, { onSuccess: close });
  };
  const c = theme.colors;
  const fontSize = theme.fontSize?.base ?? 14;
  return (
    <View style={{ padding: 8, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <TextInput
          accessibilityLabel="New label"
          placeholder="New label"
          placeholderTextColor={c.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={name}
          editable={!add.isPending}
          onChangeText={setName}
          onSubmitEditing={submit}
          style={{
            flex: 1,
            minWidth: 0,
            padding: 8,
            borderWidth: 1,
            borderRadius: 6,
            borderColor: c.border,
            color: c.foreground,
            fontSize,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add label"
          disabled={disabled}
          onPress={submit}
          style={{ padding: 8, borderRadius: 6, backgroundColor: disabled ? c.surface2 : c.accent }}
        >
          <Text style={{ color: disabled ? c.foregroundMuted : c.accentForeground, fontSize }}>
            {add.isPending ? "Adding…" : "Add"}
          </Text>
        </Pressable>
      </View>
      {add.error ? (
        <Text accessibilityRole="alert" style={{ color: c.statusDanger, fontSize: theme.fontSize?.sm ?? 12 }}>
          {add.error.message}
        </Text>
      ) : null}
    </View>
  );
}

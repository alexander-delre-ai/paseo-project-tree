import {
  openExternalUrl,
  useHosts,
  usePaseo,
  useProject,
  useProjects,
  useSettings,
  useWorkspace,
  useWorkspaces,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { copyText, Icon, ProjectIcon, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View, type ViewStyle } from "react-native";
import { DropTarget, Ghost, dragKey, useDrag, useDragHandle, type DragApi, type DragItem } from "./drag";
import { displayMenu } from "./display-menu";
import { Menu } from "./menu";
import { useGroupPins } from "./pins";
import { RunningRing, WaitingRing } from "./status-ring";
import { dismissOnOutsidePress, hasHoverPointer, showWorkspacePreview } from "./web";
import { WorkspaceContextMenu } from "./workspace-menu";
import { filterActive, labelFilterActive, matchesFilter } from "../shared/filter";
import { checkState, prState, timeAgo, type CheckState, type PrState } from "../shared/meta";
import { moveGroup, orderGroups } from "../shared/order";
import { compareWorkspaces } from "../shared/sort";
import { layout, ROW_SPACING, STACK_KEY, stackOf } from "../shared/stacks";

type Prefs = ReturnType<typeof layout.schema.parse>;
const DEFAULTS: Prefs = layout.schema.parse({});

type Styles = ReturnType<typeof makeStyles>;

interface Shared {
  view: PluginSidebarViewProps;
  s: Styles;
  isCollapsed: (key: string) => boolean;
  toggle: (key: string) => void;
  editing: string | null;
  setEditing: (key: string | null) => void;
  prs: ReadonlyMap<string, Pr>;
  drag: DragApi;
  dragging: string | null;
  hover: string | null;
  pointerLayout: boolean;
  menuOpen: boolean;
  prefs: Prefs;
  pins: ReturnType<typeof useGroupPins>;
  openMenu: (reference: WorkspaceRef, projectKey: string, event: unknown) => void;
  renaming: string | null;
  setRenaming: (key: string | null) => void;
  selected: ReadonlyMap<string, WorkspaceRef> | null;
  toggleSelected: (reference: WorkspaceRef) => void;
}

type SidebarMenu =
  | { kind: "workspace"; reference: WorkspaceRef; projectKey: string; placement: ViewStyle }
  | { kind: "display"; placement: ViewStyle };

// Right-click arrives as a web mouse event, long-press as a responder event; both carry pageX/Y.
function eventPoint(event: unknown): { x: number; y: number } | null {
  const e = event as { pageX?: number; pageY?: number; nativeEvent?: { pageX?: number; pageY?: number } };
  const x = e?.nativeEvent?.pageX ?? e?.pageX;
  const y = e?.nativeEvent?.pageY ?? e?.pageY;
  return typeof x === "number" && typeof y === "number" ? { x, y } : null;
}

const checkLabels = {
  success: "passed",
  failure: "failed",
  pending: "running",
  skipped: "skipped",
  cancelled: "cancelled",
} as const;
type CheckLabel = (typeof checkLabels)[keyof typeof checkLabels];

interface Pr {
  url: string;
  number: number | null;
  state: PrState;
  checks: CheckState | null;
  checkCounts: Map<CheckLabel, number>;
}

interface Group {
  stack: string | null;
  items: readonly WorkspaceRef[];
}

interface PinnedGroup {
  projectKey: string;
  projectId: string;
  stack: string;
  items: readonly WorkspaceRef[];
}

type Snap = {
  project: ProjectRef | null;
  metadata: Readonly<Record<string, unknown>>;
  pinnedAt: string | null;
  background: boolean;
  labels: readonly string[];
};

export function Stacks(view: PluginSidebarViewProps) {
  const settings = useSettings(layout);
  const prefs = settings.status === "ready" ? settings.values : DEFAULTS;
  const update = (patch: Partial<Prefs>) => {
    if (settings.status === "ready") void settings.save({ ...settings.values, ...patch }, settings.revision);
  };
  const pins = useGroupPins();
  const extra = ROW_SPACING[prefs.rowSpacing];
  const s = useMemo(
    () => makeStyles(view.theme, view.layout.compact, extra),
    [view.theme, view.layout.compact, extra],
  );
  const [editing, setEditing] = useState<string | null>(null);
  const allProjects = useProjects({ orderBy: "displayName" });
  // Same query, grouped, only to get every project's display name for the Project filter.
  const projectNames = useProjects({
    orderBy: "displayName",
    groupBy: (project) => ({ key: project.ref.key, title: project.displayName }),
  });
  const labelNames = useWorkspaces({ orderBy: "name", groupBy: (ws) => ws.labels }).map((g) => g.key);
  const groupBy = (ws: Snap) => ({
    key: JSON.stringify([ws.project?.key ?? null, ws.project?.id ?? null, stackOf(ws.metadata)]),
  });
  // Workspace pins hoist ungrouped workspaces, as in the stock sidebar. A grouped workspace stays
  // in its group; pinning the group hoists the whole group.
  const where = (ws: Snap) => matchesFilter(ws, prefs) && !(ws.pinnedAt && !stackOf(ws.metadata));
  // The chosen sort orders loose workspaces and places each group by its first member.
  const groups = useWorkspaces({ where, orderBy: (a, b) => compareWorkspaces(prefs.sort, a, b), groupBy });
  // Inside a group, always oldest first, so the base PR is on top and the tip at the bottom.
  const members = useWorkspaces({ where, orderBy: ["createdAt", "asc"], groupBy });
  const pinnedLoose = useWorkspaces({
    where: (ws) => matchesFilter(ws, prefs) && !!ws.pinnedAt && !stackOf(ws.metadata),
    orderBy: ["pinnedAt", "desc"],
  });

  const { byProject, pinnedGroups } = useMemo(() => {
    const ordered = new Map(members.map((group) => [group.key, group.items]));
    const map = new Map<string, Group[]>();
    const pinned: PinnedGroup[] = [];
    const projectIds = new Map<string, string>();
    for (const group of groups) {
      const [projectKey, projectId, stack] = JSON.parse(group.key) as [string, string, string | null];
      projectIds.set(projectKey, projectId);
      const items = stack ? (ordered.get(group.key) ?? group.items) : group.items;
      if (stack && pins.isPinned(projectId, stack)) pinned.push({ projectKey, projectId, stack, items });
      else map.set(projectKey, [...(map.get(projectKey) ?? []), { stack, items }]);
    }
    // Groups sit at the top of each project in the user's saved order; ungrouped workspaces follow.
    for (const [projectKey, list] of map) {
      const byName = new Map(list.map((g) => [g.stack, g]));
      const names = orderGroups(
        list.flatMap((g) => (g.stack ? [g.stack] : [])),
        pins.orderFor(projectIds.get(projectKey) ?? ""),
      );
      const loose = byName.get(null);
      map.set(projectKey, [...names.map((name) => byName.get(name)!), ...(loose ? [loose] : [])]);
    }
    return { byProject: map, pinnedGroups: pinned };
  }, [groups, members, pins.isPinned, pins.orderFor]);

  // Stock rules: the Project filter is an allowlist that keeps selected empty projects; a label
  // filter drops projects it leaves empty.
  const projects = allProjects.filter(
    (project) =>
      (!prefs.projects.length || prefs.projects.includes(project.key)) &&
      (!labelFilterActive(prefs) || byProject.has(project.key)),
  );
  const nothingMatches =
    filterActive(prefs) && !byProject.size && !pinnedGroups.length && !pinnedLoose.length;

  const collapsed = prefs.collapsed;
  const isCollapsed = useCallback((key: string) => collapsed.includes(key), [collapsed]);
  const toggle = useCallback(
    (key: string) => {
      if (settings.status !== "ready") return;
      const next = collapsed.includes(key)
        ? collapsed.filter((item) => item !== key)
        : [...collapsed, key];
      void settings.save({ ...settings.values, collapsed: next }, settings.revision);
    },
    [settings, collapsed],
  );

  const prs = usePullRequests();
  const paseo = usePaseo();
  const drop = useMutation({
    mutationFn: async ({ item, stack }: { item: DragItem; stack: string | null }) => {
      // A group dropped on another group goes before it; on open project space, to the end.
      if (item.kind === "group") pins.setOrder(item.projectId, moveGroup(item.shown, item.from, stack));
      else await paseo.workspaces.ref(item.reference).setMetadata({ [STACK_KEY]: stack });
    },
  });
  const { api: drag, active, hover, root, setGhost } = useDrag((item, stack) =>
    drop.mutate({ item, stack }),
  );
  const toast = useToast();
  const [menu, setMenu] = useState<SidebarMenu | null>(null);
  const displayButton = useRef<View>(null);
  const menuRef = useRef<View>(null);
  useEffect(() => {
    if (menu && menuRef.current) return dismissOnOutsidePress(menuRef.current, () => setMenu(null));
  }, [menu]);
  const [renaming, setRenaming] = useState<string | null>(null);
  // Selection mode, as in the stock "Select" action: null when off.
  const [selected, setSelected] = useState<Map<string, WorkspaceRef> | null>(null);
  const openMenu = (reference: WorkspaceRef, projectKey: string, event: unknown) => {
    const point = eventPoint(event);
    if (!point) return;
    setEditing(null);
    root.current?.measureInWindow((x, y, width, height) => {
      const top = point.y - y;
      setMenu({
        kind: "workspace",
        reference,
        projectKey,
        placement: {
          left: Math.max(4, Math.min(point.x - x, width - 264)),
          maxHeight: Math.max(top, height - top) - 4,
          ...(top > height / 2 ? { bottom: height - top } : { top }),
        },
      });
    });
  };
  const toggleDisplay = () => {
    if (menu?.kind === "display") return setMenu(null);
    displayButton.current?.measureInWindow((bx, by, bw, bh) => {
      root.current?.measureInWindow((x, y, width, height) => {
        const above = by - y;
        const below = height - above - bh;
        const right = Math.max(8, x + width - bx - bw);
        setMenu({
          kind: "display",
          placement: {
            right,
            width: Math.min(232, width - right - 8),
            maxHeight: Math.max(above, below) - 8,
            ...(above > below ? { bottom: height - above + 4 } : { top: above + bh + 4 }),
          },
        });
      });
    });
  };
  const toggleSelected = (reference: WorkspaceRef) =>
    setSelected((current) => {
      const next = new Map(current ?? []);
      if (next.has(reference.key)) next.delete(reference.key);
      else next.set(reference.key, reference);
      return next;
    });
  const archiveSelected = async () => {
    const refs = [...(selected?.values() ?? [])];
    setSelected(null);
    const results = await Promise.allSettled(refs.map((ref) => paseo.workspaces.ref(ref).archive()));
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed) toast.error(`${failed} of ${refs.length} workspaces failed to archive`);
  };
  const groupNamesFor = (projectKey: string) => [
    ...(byProject.get(projectKey) ?? []).flatMap((g) => (g.stack ? [g.stack] : [])),
    ...pinnedGroups.filter((g) => g.projectKey === projectKey).map((g) => g.stack),
  ];
  const shared: Shared = {
    ...{ view, s, isCollapsed, toggle, editing, setEditing, prs },
    ...{ drag, dragging: active ? dragKey(active) : null, hover, prefs, pins },
    pointerLayout: !view.layout.compact && hasHoverPointer(),
    menuOpen: !!menu,
    ...{ openMenu, renaming, setRenaming, selected, toggleSelected },
  };
  const pinnedFolded = isCollapsed("section:pinned");
  const listFolded = isCollapsed("section:workspaces");
  return (
    <View ref={root} style={s.fill}>
      {selected ? (
        <View style={s.selectBar}>
          <Text style={[s.detail, s.grow]}>{selected.size} selected</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Archive ${selected.size} selected`}
            disabled={!selected.size}
            onPress={() => void archiveSelected()}
            style={(state) => [
              s.barButton,
              selected.size ? s.barDanger : s.barDisabled,
              !!selected.size && ((state as { hovered?: boolean }).hovered || state.pressed) && s.barButtonHover,
            ]}
          >
            <Text style={[s.barButtonText, { color: selected.size ? s.error.color : s.detail.color }]}>Archive</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done selecting"
            onPress={() => setSelected(null)}
            style={(state) => [s.barButton, ((state as { hovered?: boolean }).hovered || state.pressed) && s.barButtonHover]}
          >
            <Text style={s.barButtonText}>Done</Text>
          </Pressable>
        </View>
      ) : null}
      {drop.error ? <Text style={s.error}>Move failed: {drop.error.message}</Text> : null}
      {pins.error ? <Text style={s.error}>Pin failed: {pins.error}</Text> : null}
      <ScrollView scrollEnabled={!active}>
        {pinnedGroups.length || pinnedLoose.length ? (
          <View>
            <SectionHeader title="Pinned" folded={pinnedFolded} onToggle={() => toggle("section:pinned")} s={s} />
            {pinnedFolded ? null : (
              <>
                {pinnedGroups.map((group) => (
                  <StackSection
                    key={`${group.projectKey}:${group.stack}`}
                    projectKey={group.projectKey}
                    projectId={group.projectId}
                    group={group}
                    stacks={[]}
                    hoisted
                    shared={shared}
                  />
                ))}
                {pinnedLoose.map((ws) => (
                  <WorkspaceRow key={ws.key} reference={ws} depth={1} hoisted shared={shared} />
                ))}
              </>
            )}
          </View>
        ) : null}
        <SectionHeader
          title="Workspaces"
          folded={listFolded}
          onToggle={() => toggle("section:workspaces")}
          s={s}
          trailing={
            <Pressable
              accessibilityRole="button"
              ref={displayButton}
              accessibilityLabel="Display preferences"
              aria-expanded={menu?.kind === "display"}
              onPress={toggleDisplay}
              style={s.action}
            >
              <Icon
                name="SlidersHorizontal"
                size={15}
                color={filterActive(prefs) ? view.theme.colors.accent : s.detail.color}
              />
            </Pressable>
          }
        />
        {listFolded ? null : nothingMatches ? (
          <View style={s.empty}>
            <Text style={s.detail}>No workspaces match</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => update({ projects: [], labels: [], unlabelled: false })}
            >
              <Text style={s.link}>Clear filters</Text>
            </Pressable>
          </View>
        ) : (
          projects.map((project) => (
            <ProjectSection
              key={project.key}
              reference={project}
              groups={byProject.get(project.key) ?? []}
              shared={shared}
            />
          ))
        )}
      </ScrollView>
      {menu ? (
        <>
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenu(null)} style={s.backdrop} />
          <View ref={menuRef} style={[s.contextMenu, menu.placement]}>
            {menu.kind === "display" ? (
              <Menu theme={view.theme} root={() => displayMenu(prefs, update, projectNames, labelNames)} />
            ) : (
              <WorkspaceContextMenu
                reference={menu.reference}
                theme={view.theme}
                groups={groupNamesFor(menu.projectKey)}
                labels={labelNames}
                pins={pins}
                close={() => setMenu(null)}
                rename={() => setRenaming(menu.reference.key)}
                select={() => setSelected(new Map([[menu.reference.key, menu.reference]]))}
                newGroup={() => setEditing(menu.reference.key)}
              />
            )}
          </View>
        </>
      ) : null}
      <Ghost setGhost={setGhost} label={active?.label ?? null} style={s.ghost} textStyle={s.label} />
    </View>
  );
}

function ProjectSection({
  reference,
  groups,
  shared,
}: {
  reference: ProjectRef;
  groups: Group[];
  shared: Shared;
}) {
  const { view, s, isCollapsed, toggle } = shared;
  const project = useProject(reference);
  const foldKey = `project:${reference.key}`;
  const stacks = groups.flatMap((group) => (group.stack ? [group.stack] : []));
  if (!project) return null;
  const folded = isCollapsed(foldKey);
  const dropId = `project:${reference.key}`;
  return (
    <DropTarget
      api={shared.drag}
      id={dropId}
      projectKey={reference.key}
      stack={null}
      style={shared.hover === dropId ? s.dropHover : null}
    >
      <View style={s.headingRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${folded ? "Expand" : "Collapse"} ${project.displayName}`}
          onPress={() => toggle(foldKey)}
          style={s.grow}
        >
          <View style={s.projectRow}>
            <ProjectIcon project={reference} size={18} displayName={project.displayName} />
            <Text numberOfLines={1} style={s.projectTitle}>
              {project.displayName}
            </Text>
            <Icon name={folded ? "ChevronRight" : "ChevronDown"} size={14} color={s.detail.color} />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`New workspace in ${project.displayName}`}
          onPress={() => view.navigation.openProject(reference)}
          style={s.action}
        >
          <Icon name="Plus" size={14} color={s.detail.color} />
        </Pressable>
      </View>
      {folded
        ? null
        : groups.map((group) =>
            group.stack ? (
              <StackSection
                key={group.stack}
                projectKey={reference.key}
                projectId={reference.id}
                group={group as Group & { stack: string }}
                stacks={stacks}
                shared={shared}
              />
            ) : (
              group.items.map((ws) => (
                <WorkspaceRow key={ws.key} reference={ws} depth={1} shared={shared} />
              ))
            ),
          )}
    </DropTarget>
  );
}

function StackSection({
  projectKey,
  projectId,
  group,
  stacks,
  hoisted = false,
  shared,
}: {
  projectKey: string;
  projectId: string;
  group: { stack: string; items: readonly WorkspaceRef[] };
  stacks: string[];
  hoisted?: boolean;
  shared: Shared;
}) {
  const { view, s, isCollapsed, toggle, pins, drag, dragging } = shared;
  const pinned = pins.isPinned(projectId, group.stack);
  const grip = useDragHandle(drag, {
    kind: "group",
    projectKey,
    projectId,
    from: group.stack,
    shown: stacks,
    label: group.stack,
  });
  // Pinned groups leave their project, so they show its icon the way stock pinned rows do.
  const project = useWorkspace(group.items[0], (item) => item.project);
  const paseo = usePaseo();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group.stack);
  const foldKey = `stack:${projectKey}:${group.stack}`;
  const folded = isCollapsed(foldKey);
  // A stack is just the shared metadata value, so renaming rewrites it on every member.
  // Renaming onto an existing stack name merges the two.
  const rename = useMutation({
    mutationFn: (next: string) =>
      Promise.all(
        group.items.map((ws) => paseo.workspaces.ref(ws).setMetadata({ [STACK_KEY]: next })),
      ),
    onSuccess: (_, next) => {
      pins.rename(projectId, group.stack, next);
      setRenaming(false);
    },
  });
  const submit = () => {
    const next = name.trim();
    if (!next || next === group.stack) return setRenaming(false);
    rename.mutate(next);
  };
  const startRename = () => {
    setName(group.stack);
    rename.reset();
    setRenaming(true);
  };
  const dropId = `stack:${projectKey}:${group.stack}`;
  return (
    <DropTarget
      api={shared.drag}
      id={dropId}
      projectKey={projectKey}
      stack={group.stack}
      style={[
        shared.hover === dropId ? s.dropHover : null,
        dragging === `group:${group.stack}` ? s.dragSource : null,
      ]}
    >
      <View style={s.headingRow}>
        {renaming ? (
          <TextInput
            value={name}
            onChangeText={setName}
            onSubmitEditing={submit}
            autoFocus
            selectTextOnFocus
            accessibilityLabel={`Rename group ${group.stack}`}
            editable={!rename.isPending}
            style={[s.input, s.grow, s.renameInput]}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${folded ? "Expand" : "Collapse"} group ${group.stack}`}
            onPress={() => toggle(foldKey)}
            onLongPress={startRename}
            style={[s.row, s.grow, s.indent1]}
          >
            <View style={s.titleLine}>
              {hoisted && project ? (
                <ProjectIcon project={project} size={16} />
              ) : (
                <Icon name="Layers" size={14} color={s.detail.color} />
              )}
              <Text numberOfLines={1} style={[s.stackTitle, s.shrink]}>
                {group.stack}
              </Text>
              <Text style={s.detail}>{group.items.length}</Text>
              <Icon
                name={folded ? "ChevronRight" : "ChevronDown"}
                size={14}
                color={s.detail.color}
              />
            </View>
          </Pressable>
        )}
        {renaming || hoisted ? null : (
          <View
            {...grip}
            accessibilityLabel={`Drag group ${group.stack} to reorder`}
            style={s.action}
          >
            <Icon name="GripVertical" size={14} color={s.detail.color} />
          </View>
        )}
        {renaming ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pinned ? `Unpin group ${group.stack}` : `Pin group ${group.stack} to top`}
            onPress={() => pins.setPinned(projectId, group.stack, !pinned)}
            style={s.action}
          >
            <Icon name={pinned ? "PinOff" : "Pin"} size={13} color={s.detail.color} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={renaming ? "Cancel rename" : `Rename group ${group.stack}`}
          onPress={renaming ? () => setRenaming(false) : startRename}
          style={s.action}
        >
          <Icon name={renaming ? "X" : "Pencil"} size={13} color={s.detail.color} />
        </Pressable>
      </View>
      {rename.error ? (
        <Text style={s.error}>
          Rename failed, some workspaces may still use the old name: {rename.error.message}
        </Text>
      ) : null}
      {folded
        ? null
        : group.items.map((ws) => (
            <WorkspaceRow key={ws.key} reference={ws} depth={2} shared={shared} />
          ))}
    </DropTarget>
  );
}

function WorkspaceRow({
  reference,
  depth,
  hoisted = false,
  shared,
}: {
  reference: WorkspaceRef;
  depth: 1 | 2;
  hoisted?: boolean;
  shared: Shared;
}) {
  const { view, s, editing, setEditing, prs, drag, dragging, prefs, selected } = shared;
  const paseo = usePaseo();
  const toast = useToast();
  const menuButton = useRef<View>(null);
  const row = useRef<View>(null);
  const preview = useRef<View>(null);
  const [hovered, setHovered] = useState(false);
  const [menuFocused, setMenuFocused] = useState(false);
  const ws = useWorkspace(reference, (item) => ({
    id: item.id,
    directory: item.directory,
    project: item.project,
    projectKey: item.project?.key ?? "",
    projectName: item.projectDisplayName,
    title: item.title ?? item.name,
    name: item.name,
    branch: item.branch,
    archiving: item.archivingAt !== null,
    indicator: item.indicator,
    status: item.indicatorLabel,
    statusEnteredAt: item.statusEnteredAt,
    additions: item.diffStat?.additions ?? null,
    deletions: item.diffStat?.deletions ?? null,
    // Joined so the shallow selector comparison sees a stable value.
    labels: item.labels.join("\n"),
    stack: stackOf(item.metadata),
  }));
  const grip = useDragHandle(
    drag,
    ws ? { kind: "workspace", reference, projectKey: ws.projectKey, from: ws.stack, label: ws.title } : null,
  );
  const canHover = shared.pointerLayout && !shared.menuOpen && !dragging && !selected &&
    shared.renaming !== reference.key && editing !== reference.key && ws && !ws.archiving;
  const showPreview = hovered && canHover;
  useLayoutEffect(() => {
    if (!hovered) return;
    const close = () => setHovered(false);
    if (!showPreview || !row.current || !preview.current) return close();
    return showWorkspacePreview(row.current, preview.current, close);
  }, [hovered, showPreview]);
  if (!ws) return null;
  const showActions = !shared.pointerLayout || showPreview || menuFocused || dragging === reference.key;
  // Stock "Title" choices: the workspace title, or the branch name falling back to the name.
  const label = prefs.title === "branch" ? (ws.branch ?? ws.name) : ws.title;
  const active = view.active.workspace?.key === reference.key;
  const openMenu = (event: unknown) => shared.openMenu(reference, ws.projectKey, event);
  // Keyboard activation has no pointer position. Anchor the menu to the button for every press.
  const openButtonMenu = () =>
    menuButton.current?.measureInWindow((x, y, width, height) =>
      openMenu({ pageX: x + width / 2, pageY: y + height / 2 }),
    );
  const pr = prs.get(ws.id);
  const c = view.theme.colors;
  const labels = prefs.showLabels && ws.labels ? ws.labels.split("\n") : [];
  const showPr = prefs.showPullRequest && pr?.number != null;
  const showChecks = prefs.checks !== "hidden" && !!pr?.checks;
  const branch = prefs.showBranch ? ws.branch : null;
  const projectName = hoisted && prefs.showProject ? ws.projectName : null;
  // Stock "Last activity" is the time since the status changed.
  // shortcut: refreshes when the view re-renders (at least every PR poll), not on its own timer.
  const ago = ws.archiving
    ? "Archiving…"
    : prefs.trailing === "lastActivity"
      ? timeAgo(ws.statusEnteredAt, Date.now())
      : null;
  const diff = prefs.trailing === "diffStats" && ws.additions !== null ? ws : null;
  const dot = dotColor(ws.indicator, c);
  const statusMark =
    ws.indicator === "needs_input" ? (
      <Icon name="CircleAlert" size={12} color={dot} />
    ) : ws.indicator === "running" ? (
      <RunningRing color={dot} />
    ) : ws.indicator === "waiting" ? (
      <WaitingRing color={dot} />
    ) : (
      <View style={[s.dot, { backgroundColor: dot }]} />
    );
  return (
    <View style={dragging === reference.key || ws.archiving ? s.dragSource : null}>
      <View
        ref={row}
        // Scrolling can fire pointer-enter on a new row under a stationary mouse.
        onPointerMove={({ nativeEvent }) => {
          if (!hovered && canHover && nativeEvent.pointerType === "mouse" && !nativeEvent.buttons) setHovered(true);
        }}
        onPointerLeave={() => setHovered(false)}
        style={[s.headingRow, active ? s.active : null]}
      >
        {showPreview ? <View pointerEvents="none" style={[s.backdrop, s.hoverTint]} /> : null}
        {active ? <View pointerEvents="none" style={s.activeBar} /> : null}
        <View style={[s.wsRow, s.grow, depth === 2 ? s.indent2 : s.indent1]}>
          {/* Keep the row and PR as sibling controls so Enter activates only the focused one. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${label}${ws.status ? `, ${ws.status}` : ""}`}
            aria-current={active ? "page" : undefined}
            accessibilityState={{ selected: selected ? selected.has(reference.key) : active }}
            onPress={() => {
              setHovered(false);
              if (selected) shared.toggleSelected(reference);
              else view.navigation.openWorkspace(reference);
            }}
            // Like the stock row: right-click on web, long-press on touch. A long-press handler on
            // web would make react-native-web swallow the click that ends a held press.
            onLongPress={Platform.OS === "web" ? undefined : openMenu}
            {...({
              onContextMenu: (event: { preventDefault?: () => void }) => {
                event.preventDefault?.();
                openMenu(event);
              },
            } as object)}
            style={s.backdrop}
          />
          <View
            pointerEvents={shared.renaming === reference.key ? "auto" : "none"}
            style={[s.titleLine, shared.pointerLayout && showActions ? { paddingRight: 76 } : null]}
          >
            {selected ? (
              <View style={s.dotSlot}>
                <Icon
                  name={selected.has(reference.key) ? "SquareCheck" : "Square"}
                  size={14}
                  color={selected.has(reference.key) ? view.theme.colors.accent : s.detail.color}
                />
              </View>
            ) : hoisted && ws.project ? (
              // Hoisted rows lead with the project icon and carry the status as a badge.
              <View>
                <ProjectIcon project={ws.project} size={16} />
                <View style={s.badge}>{statusMark}</View>
              </View>
            ) : (
              <View style={s.dotSlot}>{statusMark}</View>
            )}
            {shared.renaming === reference.key ? (
              <TextInput
                defaultValue={ws.title}
                autoFocus
                selectTextOnFocus
                accessibilityLabel="Workspace title"
                onBlur={() => shared.setRenaming(null)}
                onSubmitEditing={({ nativeEvent }) => {
                  shared.setRenaming(null);
                  // An empty title clears the custom title, as in the stock rename.
                  paseo.workspaces
                    .ref(reference)
                    .setTitle(nativeEvent.text.trim() || null)
                    .catch((error: Error) => toast.error(`Rename failed: ${error.message}`));
                }}
                style={[s.input, s.grow, { marginHorizontal: 0, marginVertical: 0 }]}
              />
            ) : (
              <Text numberOfLines={1} style={[s.label, s.grow, showPreview ? { opacity: 1 } : null, active ? s.activeTitle : null]}>
                {label}
              </Text>
            )}
            {ago && !showPreview ? <Text style={s.detail}>{ago}</Text> : null}
            {diff && !showPreview ? (
              <Text style={s.detail}>
                <Text style={{ color: c.statusSuccess }}>+{diff.additions}</Text>{" "}
                <Text style={{ color: c.statusDanger }}>-{diff.deletions}</Text>
              </Text>
            ) : null}
          </View>
          {branch || projectName || showPr || showChecks || labels.length ? (
            <View pointerEvents="box-none" style={s.metaLine}>
              {branch ? (
                <View pointerEvents="none" style={[s.metaItem, s.shrink]}>
                  <Icon name="GitBranch" size={12} color={c.foregroundMuted} />
                  <Text numberOfLines={1} style={s.detail}>{branch}</Text>
                </View>
              ) : null}
              {projectName ? (
                <View pointerEvents="none" style={[s.metaItem, s.shrink]}>
                  <Icon name="Folder" size={12} color={c.foregroundMuted} />
                  <Text numberOfLines={1} style={s.detail}>{projectName}</Text>
                </View>
              ) : null}
              {showPr && pr ? <PullRequest pr={pr} s={s} view={view} /> : null}
              {showChecks && pr?.checks ? (
                <Checks state={pr.checks} iconOnly={prefs.checks === "icon"} s={s} view={view} />
              ) : null}
              {labels.map((label) => (
                <View key={label} pointerEvents="none" style={s.pill}>
                  <Text style={s.pillText}>{label}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        <View
          pointerEvents={showActions ? "auto" : "none"}
          style={[s.headingRow, shared.pointerLayout ? s.hoverActions : null, !showActions ? { opacity: 0 } : null]}
        >
          <View
            {...grip}
            accessibilityLabel={`Drag ${label} into a group`}
            accessibilityHint="Or use the more button to choose a group"
            style={s.action}
          >
            <Icon name="GripVertical" size={14} color={s.detail.color} />
          </View>
          {showPreview ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Archive ${label}`}
              onPress={() => {
                setHovered(false);
                paseo.workspaces.ref(reference).archive().catch((error: Error) => toast.error(`Archive failed: ${error.message}`));
              }}
              style={s.action}
            >
              <Icon name="Archive" size={14} color={s.detail.color} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            ref={menuButton}
            accessibilityLabel={`Workspace actions for ${label}`}
            onFocus={() => setMenuFocused(true)}
            onBlur={() => setMenuFocused(false)}
            onPress={openButtonMenu}
            style={s.action}
          >
            <Icon name="EllipsisVertical" size={14} color={s.detail.color} />
          </Pressable>
        </View>
        {showPreview ? (
          <View ref={preview} style={s.preview} accessibilityLabel={`Details for ${ws.title}`}>
            <WorkspaceDetails ws={ws} hostId={reference.hostId} pr={pr} s={s} view={view} />
          </View>
        ) : null}
      </View>
      {editing === reference.key ? (
        <NewGroupInput reference={reference} close={() => setEditing(null)} s={s} />
      ) : null}
    </View>
  );
}

function NewGroupInput({
  reference,
  close,
  s,
}: {
  reference: WorkspaceRef;
  close: () => void;
  s: Styles;
}) {
  const paseo = usePaseo();
  const assign = useMutation({
    mutationFn: (name: string) => paseo.workspaces.ref(reference).setMetadata({ [STACK_KEY]: name }),
    onSuccess: close,
  });
  return (
    <View style={s.editor}>
      <View style={s.headingRow}>
        <TextInput
          autoFocus
          onSubmitEditing={({ nativeEvent }) => {
            const name = nativeEvent.text.trim();
            if (name) assign.mutate(name);
          }}
          placeholder="New group name"
          placeholderTextColor={s.detail.color}
          accessibilityLabel="New group name"
          editable={!assign.isPending}
          style={[s.input, s.grow]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel new group"
          onPress={close}
          disabled={assign.isPending}
          style={s.action}
        >
          <Icon name="X" size={14} color={s.detail.color} />
        </Pressable>
      </View>
      {assign.error ? <Text style={s.error}>{assign.error.message}</Text> : null}
    </View>
  );
}

function WorkspaceDetails({ ws, hostId, pr, s, view }: {
  ws: { title: string; branch: string | null; directory: string; additions: number | null; deletions: number | null };
  hostId: string;
  pr?: Pr;
  s: Styles;
  view: PluginSidebarViewProps;
}) {
  const host = useHosts().find((item) => item.serverId === hostId);
  const toast = useToast();
  const c = view.theme.colors;
  const folder = ws.directory.split(/[\\/]/).filter(Boolean).at(-1) ?? ws.directory;
  const copyRow = (icon: string, label: string, value: string, text = value) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => void copyText(value).then(() => toast.show("Copied"), () => toast.error(`${label} failed`))}
      style={s.previewRow}
    >
      <Icon name={icon} size={12} color={c.foregroundMuted} />
      <Text style={[s.detail, s.shrink]} numberOfLines={1}>{text}</Text>
    </Pressable>
  );
  return (
    <>
      <Text style={s.previewTitle}>{ws.title}</Text>
      {pr?.number != null ? <PullRequest pr={pr} s={s} view={view} /> : null}
      {ws.additions !== null ? (
        <View style={s.previewRow}>
          <Icon name="FileDiff" size={12} color={c.foregroundMuted} />
          <Text style={[s.detail, { color: c.statusSuccess }]}>+{ws.additions}</Text>
          <Text style={[s.detail, { color: c.statusDanger }]}>-{ws.deletions}</Text>
        </View>
      ) : null}
      <View style={s.previewRow}>
        <Icon name="Server" size={12} color={c.foregroundMuted} />
        <Text style={[s.detail, s.shrink]} numberOfLines={1}>{host?.label.trim() || hostId}</Text>
      </View>
      {ws.branch ? copyRow("GitBranch", "Copy branch name", ws.branch) : null}
      {ws.directory ? copyRow("Folder", "Copy path", ws.directory, folder) : null}
      {pr?.checks ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open checks${pr.number == null ? "" : ` for pull request ${pr.number}`}`}
          accessibilityHint={Array.from(pr.checkCounts, ([state, count]) => `${count} ${state}`).join(", ") || pr.checks}
          onPress={() => openPr(pr, toast, true)}
          style={[s.previewRow, s.previewChecks]}
        >
          <Icon name="ListChecks" size={12} color={c.foregroundMuted} />
          <Text style={[s.detail, s.grow]}>Checks</Text>
          {pr.checkCounts.size ? Array.from(pr.checkCounts, ([status, count]) => (
            <Checks key={status} state={status} count={count} s={s} view={view} />
          )) : <Checks state={pr.checks} s={s} view={view} />}
        </Pressable>
      ) : null}
    </>
  );
}

function openPr(pr: Pr, toast: ReturnType<typeof useToast>, checks = false) {
  if (!/^https?:\/\//i.test(pr.url)) return toast.error("Invalid pull request URL");
  const url = checks ? pr.url.replace(/(\/pull\/\d+)\/?(?=[?#]|$)/, "$1/checks") : pr.url;
  void openExternalUrl(url).catch(() => toast.error(`Could not open pull request ${pr.number}`));
}

function PullRequest({ pr, s, view }: { pr: Pr; s: Styles; view: PluginSidebarViewProps }) {
  const c = view.theme.colors;
  const toast = useToast();
  // Stock: open is green, merged uses the merged color (accent here, plugins get no purple token),
  // closed is red; merged and closed append the state word.
  const [icon, color, word] =
    pr.state === "merged"
      ? ["GitMerge", c.accent, " Merged"]
      : pr.state === "closed"
        ? ["GitPullRequestClosed", c.statusDanger, " Closed"]
        : ["GitPullRequest", c.statusSuccess, ""];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open pull request ${pr.number}${word}`}
      onPress={() => openPr(pr, toast)}
      style={s.metaItem}
    >
      <Icon name={icon} size={12} color={color} />
      <Text style={s.detail}>
        {pr.number}
        {word}
      </Text>
    </Pressable>
  );
}

function Checks({
  state,
  iconOnly,
  count,
  s,
  view,
}: {
  state: CheckLabel;
  iconOnly?: boolean;
  count?: number;
  s: Styles;
  view: PluginSidebarViewProps;
}) {
  const c = view.theme.colors;
  const [icon, color] = {
    failed: ["CircleX", c.statusDanger],
    passed: ["CircleCheck", c.statusSuccess],
    running: ["LoaderCircle", c.statusWarning],
    skipped: ["CircleMinus", c.foregroundMuted],
    cancelled: ["Ban", c.foregroundMuted],
  }[state];
  return (
    <View pointerEvents="none" style={s.metaItem}>
      <Icon name={icon} size={12} color={color} />
      {iconOnly ? null : <Text style={[s.detail, { color }]}>{count ?? state}</Text>}
    </View>
  );
}

// Same buckets as the default sidebar's status dot; idle workspaces get a quiet gray dot.
function dotColor(indicator: string, c: PluginSidebarViewProps["theme"]["colors"]) {
  if (indicator === "needs_input") return c.statusWarning;
  if (indicator === "failed") return c.statusDanger;
  if (indicator === "running" || indicator === "waiting") return c.accent;
  if (indicator === "attention") return c.statusSuccess;
  return c.border;
}

// PR data is not on the plugin workspace snapshot, so read the full workspace records once
// and share them across rows through the plugin's query cache.
// shortcut: only covers the plugin's selected host; key by host if you run several hosts.
function usePullRequests(): ReadonlyMap<string, Pr> {
  const paseo = usePaseo();
  const { data } = useQuery({
    queryKey: ["pull-requests"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const map = new Map<string, Pr>();
      let cursor: string | undefined;
      do {
        const page = await paseo.workspaces.list({ page: { limit: 200, cursor } });
        for (const ws of page.entries) {
          const pr = ws.githubRuntime?.pullRequest;
          if (!pr) continue;
          const checkCounts = new Map<CheckLabel, number>();
          for (const { status } of pr.checks ?? []) {
            const state = checkLabels[status];
            checkCounts.set(state, (checkCounts.get(state) ?? 0) + 1);
          }
          map.set(ws.id, {
            url: pr.url,
            number: pr.number ?? null,
            state: prState(pr),
            checks: checkState(pr),
            checkCounts,
          });
        }
        cursor = page.pageInfo.hasMore ? (page.pageInfo.nextCursor ?? undefined) : undefined;
      } while (cursor);
      return map;
    },
  });
  return data ?? EMPTY;
}
const EMPTY: ReadonlyMap<string, Pr> = new Map();

// Fonts follow the default sidebar: titles base/400/20pt, meta and time sm, project 13/500 muted.
function makeStyles(theme: PluginSidebarViewProps["theme"], compact: boolean, extra: number) {
  const c = theme.colors;
  const base = theme.fontSize?.base ?? 14;
  const sm = theme.fontSize?.sm ?? 12;
  return {
    fill: { flex: 1 },
    grow: { flex: 1, minWidth: 0 },
    dropHover: { backgroundColor: c.surface1, borderRadius: 6 },
    dragSource: { opacity: 0.4 },
    ghost: {
      position: "absolute",
      maxWidth: 240,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: c.accent,
      backgroundColor: c.surface2,
    },
    headingRow: { flexDirection: "row", alignItems: "center" },
    row: { minHeight: 28, paddingHorizontal: 12, paddingVertical: 4, justifyContent: "center" },
    // Stock workspace row: 36pt (44pt touch) tall with 8pt padding; `extra` is the user's spacing.
    wsRow: {
      minHeight: compact ? 44 : 36,
      paddingHorizontal: 12,
      paddingVertical: 8 + extra,
      justifyContent: "center",
    },
    indent1: { paddingLeft: 20 },
    indent2: { paddingLeft: 32 },
    hoverActions: { position: "absolute", right: 4, top: 4 + extra },
    preview: {
      position: "absolute",
      width: 260,
      backgroundColor: c.surface1,
      borderColor: c.border,
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 5,
      shadowColor: c.foreground,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
    },
    previewTitle: { color: c.foreground, fontSize: base, lineHeight: 18, marginBottom: 2 },
    previewRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    previewChecks: { marginHorizontal: -12, paddingHorizontal: 12, borderTopWidth: 1, borderColor: c.border, paddingTop: 6 },
    // The sidebar itself can be surface2, so tint the background without dimming the row content.
    hoverTint: { backgroundColor: c.foreground, opacity: 0.08, borderRadius: 8 },
    active: { backgroundColor: c.surface2, borderRadius: 6 },
    activeBar: {
      position: "absolute",
      left: 4,
      top: 6,
      bottom: 6,
      width: 3,
      borderRadius: 2,
      backgroundColor: c.accent,
    },
    activeTitle: { opacity: 1, fontWeight: "600" },
    projectRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 6 },
    projectTitle: { flex: 1, minWidth: 0, color: c.foregroundMuted, fontSize: 13, lineHeight: 16, fontWeight: "500" , userSelect: "none" },
    titleLine: { flexDirection: "row", alignItems: "center", gap: 8 },
    dotSlot: { width: 14, alignItems: "center" },
    dot: { width: 7, height: 7, borderRadius: 4 },
    metaLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingLeft: 20, paddingTop: 3 },
    metaItem: { flexDirection: "row", alignItems: "center", gap: 3 },
    pill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, backgroundColor: c.surface2 },
    pillText: { color: c.foregroundMuted, fontSize: sm, lineHeight: 16 , userSelect: "none" },
    section: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 12, paddingTop: 12, paddingBottom: 4 },
    sectionTitle: { color: c.foregroundMuted, fontSize: sm, lineHeight: 16, userSelect: "none" },
    empty: { paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
    badge: { position: "absolute", right: -4, bottom: -4, backgroundColor: c.surface0, borderRadius: 6, padding: 1 },
    backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
    contextMenu: { position: "absolute", width: 260 },
    selectBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingLeft: 12,
      paddingRight: 12,
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderColor: c.border,
    },
    barButton: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: c.border },
    barButtonHover: { backgroundColor: c.surface2 },
    barButtonText: { color: c.foreground, fontSize: sm, lineHeight: 20, userSelect: "none" },
    barDanger: { borderColor: c.statusDanger },
    barDisabled: { opacity: 0.5 },
    action: { minWidth: 28, minHeight: 28, alignItems: "center", justifyContent: "center" },
    shrink: { flexShrink: 1, minWidth: 0 },
    stackTitle: { color: c.foreground, fontSize: base, lineHeight: 20, fontWeight: "500", opacity: 0.76 , userSelect: "none" },
    label: { color: c.foreground, fontSize: base, lineHeight: 20, fontWeight: "400", opacity: 0.76 , userSelect: "none" },
    detail: { color: c.foregroundMuted, fontSize: sm, lineHeight: 20 , userSelect: "none" },
    link: { color: c.accent, fontSize: sm, lineHeight: 20 },
    error: { color: c.statusDanger, fontSize: sm, paddingHorizontal: 12 },
    renameInput: { marginLeft: 20 },
    editor: { paddingLeft: 32, paddingBottom: 6, borderBottomWidth: 1, borderColor: c.border },
    input: {
      marginHorizontal: 12,
      marginVertical: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      fontSize: sm,
      color: c.foreground,
      borderWidth: 1,
      borderRadius: 4,
      borderColor: c.border,
    },
  } as const;
}

// Stock section header: muted title with a fold chevron after it, optional trailing control.
function SectionHeader({
  title,
  folded,
  onToggle,
  trailing,
  s,
}: {
  title: string;
  folded: boolean;
  onToggle: () => void;
  trailing?: ReactNode;
  s: Styles;
}) {
  return (
    <View style={s.headingRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${folded ? "Expand" : "Collapse"} ${title}`}
        onPress={onToggle}
        style={[s.section, s.grow]}
      >
        <Text style={s.sectionTitle}>{title}</Text>
        <Icon name={folded ? "ChevronRight" : "ChevronDown"} size={12} color={s.detail.color} />
      </Pressable>
      {trailing}
    </View>
  );
}

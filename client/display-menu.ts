import type { z } from "zod";
import type { MenuItem } from "./menu";
import { SORTS, type Sort } from "../shared/sort";
import { ROW_SPACING, type layout } from "../shared/stacks";

type Prefs = z.infer<typeof layout.schema>;
type Update = (patch: Partial<Prefs>) => void;

const choice = <T extends string>(label: string, value: T, current: T, set: (v: T) => void): MenuItem => ({
  kind: "check",
  label,
  checked: value === current,
  onPress: () => set(value),
});

const toggle = (list: readonly string[], item: string) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

// Same order and labels as the stock display menu. Grouping and Host are left out: this view is
// always grouped by project, and plugins see one host.
export function displayMenu(
  p: Prefs,
  update: Update,
  projects: readonly { key: string; title: string | null }[],
  labels: readonly string[],
): MenuItem[] {
  const items: MenuItem[] = [
    {
      kind: "page",
      label: "Sort",
      value: SORTS[p.sort],
      page: () =>
        (Object.keys(SORTS) as Sort[]).map((sort) => choice(SORTS[sort], sort, p.sort, (s) => update({ sort: s }))),
    },
    {
      kind: "page",
      label: "Title",
      value: p.title === "title" ? "Title" : "Branch name",
      page: () => [
        choice("Title", "title", p.title, (title) => update({ title })),
        choice("Branch name", "branch", p.title, (title) => update({ title })),
      ],
    },
    {
      kind: "page",
      label: "Show",
      page: () => [
        { kind: "check", label: "Branch", checked: p.showBranch, onPress: () => update({ showBranch: !p.showBranch }) },
        { kind: "check", label: "Project", checked: p.showProject, onPress: () => update({ showProject: !p.showProject }) },
        {
          kind: "check",
          label: "Pull request",
          checked: p.showPullRequest,
          onPress: () => update({ showPullRequest: !p.showPullRequest }),
        },
        { kind: "check", label: "Labels", checked: p.showLabels, onPress: () => update({ showLabels: !p.showLabels }) },
        {
          kind: "page",
          label: "Checks",
          value: { iconText: "Icon and text", icon: "Icon only", hidden: "Hidden" }[p.checks],
          page: () => [
            choice("Icon and text", "iconText", p.checks, (checks) => update({ checks })),
            choice("Icon only", "icon", p.checks, (checks) => update({ checks })),
            choice("Hidden", "hidden", p.checks, (checks) => update({ checks })),
          ],
        },
        { kind: "separator" },
        // Picking the choice that is showing clears the slot, as in the stock menu.
        {
          kind: "check",
          label: "Diff stats",
          checked: p.trailing === "diffStats",
          onPress: () => update({ trailing: p.trailing === "diffStats" ? "none" : "diffStats" }),
        },
        {
          kind: "check",
          label: "Last activity",
          checked: p.trailing === "lastActivity",
          onPress: () => update({ trailing: p.trailing === "lastActivity" ? "none" : "lastActivity" }),
        },
        { kind: "separator" },
        {
          kind: "page",
          label: "Row spacing",
          value: { stock: "Stock", comfortable: "Comfortable", spacious: "Spacious" }[p.rowSpacing],
          page: () =>
            (Object.keys(ROW_SPACING) as (keyof typeof ROW_SPACING)[]).map((rowSpacing) =>
              choice(
                { stock: "Stock", comfortable: "Comfortable", spacious: "Spacious" }[rowSpacing],
                rowSpacing,
                p.rowSpacing,
                (v) => update({ rowSpacing: v }),
              ),
            ),
        },
      ],
    },
  ];
  if (projects.length > 1 || p.projects.length)
    items.push(
      { kind: "separator" },
      {
        kind: "page",
        label: "Project",
        value: p.projects.length ? `${p.projects.length} selected` : undefined,
        page: () => [
          { kind: "check", label: "All projects", checked: !p.projects.length, onPress: () => update({ projects: [] }) },
          ...projects.map(
            (project): MenuItem => ({
              kind: "check",
              label: project.title ?? project.key,
              checked: p.projects.includes(project.key),
              onPress: () => update({ projects: toggle(p.projects, project.key) }),
            }),
          ),
        ],
      },
    );
  const labelActive = p.labels.length > 0 || p.unlabelled;
  if (labels.length || labelActive)
    items.push(
      { kind: "separator" },
      {
        kind: "page",
        label: "Labels",
        value: labelActive ? `${p.labels.length + (p.unlabelled ? 1 : 0)} selected` : undefined,
        page: () => [
          ...labels.map(
            (label): MenuItem => ({
              kind: "check",
              label,
              checked: p.labels.includes(label),
              onPress: () => update({ labels: toggle(p.labels, label) }),
            }),
          ),
          { kind: "check", label: "Unlabelled", checked: p.unlabelled, onPress: () => update({ unlabelled: !p.unlabelled }) },
          ...(labelActive
            ? [{ kind: "check", label: "Clear filter", checked: false, onPress: () => update({ labels: [], unlabelled: false }) } as MenuItem]
            : []),
        ],
      },
    );
  items.push(
    { kind: "separator" },
    {
      kind: "check",
      label: "Show background",
      checked: p.showBackground,
      onPress: () => update({ showBackground: !p.showBackground }),
    },
  );
  return items;
}

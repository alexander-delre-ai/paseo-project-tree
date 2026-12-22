import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

// Stored on the workspace on the daemon, so every device sees the same stacks.
export const STACK_KEY = "paseo-project-tree.stack";

export function stackOf(metadata: Readonly<Record<string, unknown>>): string | null {
  const value = metadata[STACK_KEY];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// Extra padding above and below each workspace row, on top of the stock sidebar's.
export const ROW_SPACING = { stock: 0, comfortable: 4, spacious: 8 } as const;

// Display choices stay on this device, like the stock sidebar's filters.
export const layout = defineSettings({
  id: "layout",
  scope: "device",
  version: 1,
  schema: z.object({
    collapsed: z.array(z.string()).default([]),
    rowSpacing: z.enum(["stock", "comfortable", "spacious"]).default("stock"),
    sort: z.enum(["created", "lastPrompt", "status", "statusChange"]).default("created"),
    // The stock display menu's choices, with its defaults.
    title: z.enum(["title", "branch"]).default("title"),
    showBranch: z.boolean().default(false),
    showProject: z.boolean().default(false),
    showPullRequest: z.boolean().default(true),
    showLabels: z.boolean().default(true),
    checks: z.enum(["iconText", "icon", "hidden"]).default("iconText"),
    trailing: z.enum(["lastActivity", "diffStats", "none"]).default("lastActivity"),
    projects: z.array(z.string()).default([]),
    labels: z.array(z.string()).default([]),
    unlabelled: z.boolean().default(false),
    showBackground: z.boolean().default(false),
  }),
});

// Group pins and group order are shared through the daemon, like stock workspace pins.
// Pin entries are JSON [projectId, groupName]; order maps projectId to group names.
// Project ids are per host, and this document is too.
export const pins = defineSettings({
  id: "pins",
  scope: "host",
  version: 1,
  schema: z.object({
    groups: z.array(z.string()).default([]),
    order: z.record(z.string(), z.array(z.string())).default({}),
  }),
});

export const pinKey = (projectId: string, group: string) => JSON.stringify([projectId, group]);

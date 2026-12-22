# Changelog

All changes in the order they were made. Before the baseline commit the folder was not a git
repository, so the entries below record history that has no commits of its own.

## 2026-12-22

1. Added row spacing (Stock, Comfortable, Spacious). Stock matches the default sidebar: 36pt rows (44pt on touch) with 8pt padding.
2. Fixed folding a group resetting the other display choices.
3. Added the stock sorts: Created (default), Last prompt, Status, Status change. Inside a group the oldest workspace stays on top.
4. Renamed "stack" to "group" in everything the user sees. The metadata key and view ID stay `stack`/`stacks` so existing groupings and the view selection survive.
5. Added group pins, shared through a host settings document registered by a new server entry.
6. Added the drill-in menu component used by the display and row menus.
7. Added a Pinned section above Workspaces. Ungrouped pinned workspaces (Paseo's own pin) and pinned groups move there.
8. Added the "Workspaces" header with a sliders button that opens the stock display menu: Sort, Title, Show (branch, project, pull request, labels, checks, diff stats or last activity, row spacing), Project and Labels filters, Show background.
9. Changed the row's trailing time to stock "Last activity" (time since the status changed). Pull requests now show Merged and Closed states.
10. Removed the plugin settings screen; its choices moved into the sliders menu.
11. Groups now sit at the top of every project, in an order set by dragging a group's grip. The order is saved on the host and survives renames.
12. Added Archive to the workspace editor, and an "Archiving…" state on rows.
13. Added the right-click (long-press on touch) row menu: Copy path, Copy branch name, Rename workspace, Pin to top, Labels, Group, Select, Archive. Select adds a selection bar for bulk archive.
14. Added hover and press highlighting to menu rows, and an optional color dot for label rows.
15. Made the selection bar's Archive and Done separate bordered buttons with more spacing.
16. Added the stock running ring (spinning) and waiting ring (dashed) status marks.

## 2026-12-21

1. Created the plugin: a sidebar view that groups a project's workspaces into named stacks, stored in workspace metadata.
2. Matched the default sidebar's row facts: project icon, status dot, relative time, pull request number, check status, labels.
3. Matched the default sidebar's fonts and added renaming a stack.
4. Added dragging a workspace into a stack, or out of it.

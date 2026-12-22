Project groups keeps related workspaces together under each project in the Paseo sidebar. Use a group for a stack of pull requests when each change has its own worktree.

## Setup

Requires Paseo 0.21.3 or later on the host and in the app. Select **Project groups** under **Settings > Sidebar > Sidebar view**. No extra accounts, tokens or tools are required.

## Organize a project

- Open a workspace’s **⋯ > Group > New group…** menu. Enter a name and press Enter. For the next workspace, choose **⋯ > Group** and pick that name, or drag the workspace onto the group.
- Groups appear before ungrouped workspaces. Drag a group onto another to put it first in that pair. Inside each group, workspaces appear oldest first. The plugin does not infer pull request dependencies.
- Use the pencil to rename a group. Renaming it to another group’s name in the same project merges them. Use **Group > Remove from** to take a workspace out without archiving it.
- Pin a group from its header or an ungrouped workspace from its menu. Pinned items move above **Workspaces**. A grouped workspace stays with its group even if it was previously pinned separately.

## Navigate and filter

The active workspace has a highlighted row. Click a pull request number to open it in your browser. Use the sliders beside **Workspaces** to sort, filter by project or label, show background workspaces and adjust row spacing. **Last activity** shows time since the workspace status changed.

Right-click a workspace or press **⋯** to copy its path or branch, rename it, change labels or archive it. **Select** lets you archive several workspaces together. Archive uses Paseo’s workspace archive operation without an extra confirmation from the plugin.

To create and assign a label, open **⋯ > Labels**, type a name and press **Add** or Enter. If the name already exists, Paseo assigns that label without changing its color.

## Data and permissions

The plugin reads workspace and project information from Paseo. It checks the selected host’s workspace list every 30 seconds for pull request and check status. It stores group names in workspace metadata and saves group pins and order on the host. Filters, sorting and folded sections stay on the device.

The plugin does not contact a separate service or read repository files. Copy actions write to your clipboard. Opening a pull request passes its URL to Paseo’s external link handler. This view does not show custom label colors or badges from other plugins.

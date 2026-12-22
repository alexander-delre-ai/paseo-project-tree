import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Stacks } from "./client/stacks";

// Display settings live in the view's own sliders menu, as in the stock sidebar.
export default function contribute(client: PluginClientContext) {
  return client.addSidebarView({ id: "stacks", title: "Project groups", Component: Stacks });
}

import type { PluginServerContext } from "@getpaseo/plugin/server";
import { pins } from "./shared/stacks";

// Host-scoped settings must be registered by the daemon before clients can read them.
export default function contribute(server: PluginServerContext) {
  server.registerSettings(pins);
  return () => {};
}

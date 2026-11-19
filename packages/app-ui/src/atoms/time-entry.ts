import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const listTimeEntriesQuery = workspaceQuery("v1/time-entry/list", {
  reactivityKeys: workspaceReactivityKeys("timeEntries"),
});

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";

export const listTimeEntriesQuery = workspaceQuery("time-entry/list", {
  reactivityKeys: workspaceReactivityKeys("timeEntries"),
});

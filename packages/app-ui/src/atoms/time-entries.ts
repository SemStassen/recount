import { TimeEntry } from "@recount/domain/time-entry";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const timeEntriesReactivityKeys = workspaceReactivityKeys("timeEntries");

export const listTimeEntriesQuery = workspaceQuery("v1/time-entry/list", {
  schema: Schema.Array(TimeEntry),
  reactivityKeys: timeEntriesReactivityKeys,
});

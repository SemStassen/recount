import { TimeEntry } from "@recount/domain/time-tracking";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const timeTrackingReactivityKeys = workspaceReactivityKeys("timeTracking");

export const listTimeEntriesQuery = workspaceQuery(
  "v1/time-tracking/list-time-entries",
  {
    schema: Schema.Array(TimeEntry),
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

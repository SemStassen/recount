import { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const timeTrackingReactivityKeys = workspaceReactivityKeys("timeTracking");

export const findActiveTimerQuery = workspaceQuery(
  "v1/time-tracking/find-active-timer",
  {
    schema: Schema.NullOr(Timer),
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const listTimeEntriesQuery = workspaceQuery(
  "v1/time-tracking/list-time-entries",
  {
    schema: Schema.Array(CompletedTimeEntry),
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

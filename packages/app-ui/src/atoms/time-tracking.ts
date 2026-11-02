import { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import { ActivityId, ProjectId } from "@recount/kernel";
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

const TimeEntryTotal = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  activityId: Schema.NullOr(ActivityId),
  duration: Schema.Duration,
  timeEntryCount: Schema.Int,
});

export type TimeEntryTotal = typeof TimeEntryTotal.Type;

export const listTimeEntryTotalsQuery = workspaceQuery(
  "v1/time-tracking/list-time-entry-totals",
  {
    schema: Schema.Array(TimeEntryTotal),
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

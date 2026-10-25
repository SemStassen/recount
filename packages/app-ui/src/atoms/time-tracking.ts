import { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import { ActivityId, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const timeTrackingReactivityKeys = workspaceReactivityKeys("timeTracking");

export const getActiveTimerQuery = workspaceQuery(
  "v1/time-tracking/get-active-timer",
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

export const startTimerMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/start-timer"),
  {
    schema: Timer,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const stopTimerMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/stop-timer"),
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const createTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/create-time-entry"),
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const updateTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/update-time-entry"),
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const deleteTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/delete-time-entry"),
  {
    schema: Schema.Void,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const splitTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/split-time-entry"),
  {
    schema: Schema.Tuple([CompletedTimeEntry, CompletedTimeEntry]),
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const mergeTimeEntriesMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/merge-time-entries"),
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

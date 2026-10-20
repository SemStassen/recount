import { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import { Schema } from "effect";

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

export const startTimerMutation = workspaceMutation(
  "v1/time-tracking/start-timer",
  {
    schema: Timer,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const stopTimerMutation = workspaceMutation(
  "v1/time-tracking/stop-timer",
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const createTimeEntryMutation = workspaceMutation(
  "v1/time-tracking/create-time-entry",
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const updateTimeEntryMutation = workspaceMutation(
  "v1/time-tracking/update-time-entry",
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

export const deleteTimeEntryMutation = workspaceMutation(
  "v1/time-tracking/delete-time-entry",
  {
    schema: Schema.Void,
    reactivityKeys: timeTrackingReactivityKeys,
  }
);

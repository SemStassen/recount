import { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import type { WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

import { acknowledge, removeById, upsertById } from "./acknowledged-query.ts";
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

const savedTimeEntry = (
  workspaceId: WorkspaceId,
  timeEntry: CompletedTimeEntry
) =>
  acknowledge(
    listTimeEntriesQuery(workspaceId),
    upsertById(timeEntry.id, () => timeEntry)
  );

export const startTimerMutation = workspaceMutation(
  "v1/time-tracking/start-timer",
  {
    schema: Timer,
    reactivityKeys: timeTrackingReactivityKeys,
    acknowledge: ({ workspaceId, value }) => [
      acknowledge(getActiveTimerQuery(workspaceId), () => value),
    ],
  }
);

export const stopTimerMutation = workspaceMutation(
  "v1/time-tracking/stop-timer",
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
    acknowledge: ({ workspaceId, value }) => [
      acknowledge(getActiveTimerQuery(workspaceId), () => null),
      savedTimeEntry(workspaceId, value),
    ],
  }
);

export const createTimeEntryMutation = workspaceMutation(
  "v1/time-tracking/create-time-entry",
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
    acknowledge: ({ workspaceId, value }) => [
      savedTimeEntry(workspaceId, value),
    ],
  }
);

export const updateTimeEntryMutation = workspaceMutation(
  "v1/time-tracking/update-time-entry",
  {
    schema: CompletedTimeEntry,
    reactivityKeys: timeTrackingReactivityKeys,
    acknowledge: ({ workspaceId, value }) => [
      savedTimeEntry(workspaceId, value),
    ],
  }
);

export const deleteTimeEntryMutation = workspaceMutation(
  "v1/time-tracking/delete-time-entry",
  {
    schema: Schema.Void,
    reactivityKeys: timeTrackingReactivityKeys,
    acknowledge: ({ workspaceId, payload }) => [
      acknowledge(listTimeEntriesQuery(workspaceId), removeById(payload.id)),
    ],
  }
);

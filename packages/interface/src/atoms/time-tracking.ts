import { CompletedTimeEntry, Timer } from "@recount/modules/time-tracking";
import { Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { timeTrackingReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery, workspaceMutation } from "./workspace-rpc.ts";

const timeTrackingOptions = { reactivityKeys: timeTrackingReactivityKeys };

export const startTimerMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/start-timer"),
  { ...timeTrackingOptions, schema: Timer }
);

export const stopTimerMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/stop-timer"),
  { ...timeTrackingOptions, schema: CompletedTimeEntry }
);

export const createTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/create-time-entry"),
  { ...timeTrackingOptions, schema: CompletedTimeEntry }
);

export const updateTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/update-time-entry"),
  { ...timeTrackingOptions, schema: CompletedTimeEntry }
);

export const deleteTimeEntryMutation = workspaceMutation(
  AppRpcClient.mutation("v1/time-tracking/delete-time-entry"),
  { ...timeTrackingOptions, schema: Schema.Void }
);

export const getActiveTimerQuery = workspaceQuery(
  "v1/time-tracking/get-active-timer",
  { ...timeTrackingOptions, schema: Schema.NullOr(Timer) }
);

export const getTimeEntryQuery = workspaceQuery(
  "v1/time-tracking/get-time-entry",
  { ...timeTrackingOptions, schema: CompletedTimeEntry }
);

export const listTimeEntriesQuery = workspaceQuery(
  "v1/time-tracking/list-time-entries",
  { ...timeTrackingOptions, schema: Schema.Array(CompletedTimeEntry) }
);

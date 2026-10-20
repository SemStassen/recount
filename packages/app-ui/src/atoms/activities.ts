import { Activity } from "@recount/domain/activity";
import { Duration, Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const activitiesReactivityKeys = workspaceReactivityKeys("activities");

export const listActivitiesQuery = workspaceQuery("v1/activity/list", {
  schema: Schema.Array(Activity),
  reactivityKeys: activitiesReactivityKeys,
  idleTTL: Duration.seconds(30),
});

export const getActivityQuery = workspaceQuery("v1/activity/get", {
  schema: Activity,
  reactivityKeys: activitiesReactivityKeys,
});

export const createActivityMutation = workspaceMutation("v1/activity/create", {
  schema: Activity,
  reactivityKeys: activitiesReactivityKeys,
});

export const updateActivityMutation = workspaceMutation("v1/activity/update", {
  schema: Activity,
  reactivityKeys: activitiesReactivityKeys,
});

export const archiveActivityMutation = workspaceMutation(
  "v1/activity/archive",
  { schema: Activity, reactivityKeys: activitiesReactivityKeys }
);

export const unarchiveActivityMutation = workspaceMutation(
  "v1/activity/unarchive",
  { schema: Activity, reactivityKeys: activitiesReactivityKeys }
);

export const deleteActivityMutation = workspaceMutation("v1/activity/delete", {
  schema: Schema.Void,
  reactivityKeys: activitiesReactivityKeys,
});

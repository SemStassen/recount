import { Activity } from "@recount/domain/activity";
import type { WorkspaceId } from "@recount/kernel";
import { Duration, Schema } from "effect";

import { acknowledge, removeById, upsertById } from "./acknowledged-query.ts";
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

const savedActivity = {
  schema: Activity,
  reactivityKeys: activitiesReactivityKeys,
  acknowledge: ({
    workspaceId,
    value,
  }: {
    readonly workspaceId: WorkspaceId;
    readonly value: Activity;
  }) => [
    acknowledge(
      listActivitiesQuery(workspaceId),
      upsertById(value.id, () => value)
    ),
    acknowledge(getActivityQuery(workspaceId, { id: value.id }), () => value),
  ],
};

export const createActivityMutation = workspaceMutation(
  "v1/activity/create",
  savedActivity
);

export const updateActivityMutation = workspaceMutation(
  "v1/activity/update",
  savedActivity
);

export const archiveActivityMutation = workspaceMutation(
  "v1/activity/archive",
  savedActivity
);

export const unarchiveActivityMutation = workspaceMutation(
  "v1/activity/unarchive",
  savedActivity
);

export const deleteActivityMutation = workspaceMutation("v1/activity/delete", {
  schema: Schema.Void,
  reactivityKeys: activitiesReactivityKeys,
  acknowledge: ({ workspaceId, payload }) => [
    acknowledge(listActivitiesQuery(workspaceId), removeById(payload.id)),
  ],
});

import { Activity } from "@recount/modules/activity";
import { Duration, Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

export const createActivityMutation = workspaceMutation(
  AppRpcClient.mutation("v1/activity/create"),
  {
    schema: Activity,
  }
);

export const updateActivityMutation = workspaceMutation(
  AppRpcClient.mutation("v1/activity/update"),
  {
    schema: Activity,
  }
);

export const archiveActivityMutation = workspaceMutation(
  AppRpcClient.mutation("v1/activity/archive"),
  {
    schema: Activity,
  }
);

export const unarchiveActivityMutation = workspaceMutation(
  AppRpcClient.mutation("v1/activity/unarchive"),
  {
    schema: Activity,
  }
);

export const deleteActivityMutation = workspaceMutation(
  AppRpcClient.mutation("v1/activity/delete"),
  {
    schema: Schema.Void,
  }
);

export const listActivitiesQuery = workspaceQuery("v1/activity/list", {
  schema: Schema.Array(Activity),
  idleTTL: Duration.seconds(30),
});

export const getActivityQuery = workspaceQuery("v1/activity/get", {
  schema: Activity,
});

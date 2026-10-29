import { Activity } from "@recount/domain/activity";
import { Duration, Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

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

import { Activity } from "@recount/domain/activity";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const activitiesReactivityKeys = workspaceReactivityKeys("activities");

export const listActivitiesQuery = workspaceQuery("v1/activity/list", {
  schema: Schema.Array(Activity),
  reactivityKeys: activitiesReactivityKeys,
});

export const getActivityQuery = workspaceQuery("v1/activity/get", {
  schema: Activity,
  reactivityKeys: activitiesReactivityKeys,
});

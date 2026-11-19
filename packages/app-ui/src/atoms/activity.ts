import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const activitiesReactivityKeys = workspaceReactivityKeys("activities");

export const listActivitiesQuery = workspaceQuery("v1/activity/list", {
  reactivityKeys: activitiesReactivityKeys,
});

export const getActivityQuery = workspaceQuery("v1/activity/get", {
  reactivityKeys: activitiesReactivityKeys,
});

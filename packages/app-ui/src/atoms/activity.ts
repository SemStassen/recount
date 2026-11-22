import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const activitiesReactivityKeys = workspaceReactivityKeys("activities");

export const listActivitiesQuery = workspaceQuery("activity/list", {
  reactivityKeys: activitiesReactivityKeys,
});

export const getActivityQuery = workspaceQuery("activity/get", {
  reactivityKeys: activitiesReactivityKeys,
});

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";

const activitiesReactivityKeys = workspaceReactivityKeys("activities");

export const listActivitiesQuery = workspaceQuery("activity/list", {
  reactivityKeys: activitiesReactivityKeys,
});

export const getActivityQuery = workspaceQuery("activity/get", {
  reactivityKeys: activitiesReactivityKeys,
});

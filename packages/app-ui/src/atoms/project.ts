import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";

const projectsReactivityKeys = workspaceReactivityKeys("projects");

export const listProjectsQuery = workspaceQuery("project/list", {
  reactivityKeys: projectsReactivityKeys,
});

export const getProjectQuery = workspaceQuery("project/get", {
  reactivityKeys: projectsReactivityKeys,
});

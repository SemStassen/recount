import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import type { RpcSuccess } from "./rpc.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export type ProjectView = RpcSuccess<"v1/project/get">;

const projectsReactivityKeys = workspaceReactivityKeys("projects");

export const listProjectsQuery = workspaceQuery("v1/project/list", {
  reactivityKeys: projectsReactivityKeys,
});

export const getProjectQuery = workspaceQuery("v1/project/get", {
  reactivityKeys: projectsReactivityKeys,
});

import { ProjectLink } from "@recount/domain/connector";
import { Project } from "@recount/domain/project";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { routeLoaderIdleTtl } from "./rpc.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const ProjectView = Schema.Struct({
  ...Project.fields,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: ProjectLink.fields.provider,
    })
  ),
});

export type ProjectView = typeof ProjectView.Type;

const projectsReactivityKeys = workspaceReactivityKeys("projects");

export const listProjectsQuery = workspaceQuery("v1/project/list", {
  schema: Schema.Array(ProjectView),
  reactivityKeys: projectsReactivityKeys,
  idleTTL: routeLoaderIdleTtl,
});

export const getProjectQuery = workspaceQuery("v1/project/get", {
  schema: ProjectView,
  reactivityKeys: projectsReactivityKeys,
  idleTTL: routeLoaderIdleTtl,
});

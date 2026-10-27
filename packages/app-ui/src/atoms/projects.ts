import { ProjectIntegration } from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
import { Duration, Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const ProjectView = Schema.Struct({
  ...Project.fields,
  isArchived: Schema.Boolean,
  externalProject: Schema.NullOr(
    Schema.Struct({
      provider: ProjectIntegration.fields.provider,
    })
  ),
});

export type ProjectView = typeof ProjectView.Type;

const projectsReactivityKeys = workspaceReactivityKeys("projects");

export const listProjectsQuery = workspaceQuery("v1/project/list", {
  schema: Schema.Array(ProjectView),
  reactivityKeys: projectsReactivityKeys,
  idleTTL: Duration.seconds(30),
});

export const getProjectQuery = workspaceQuery("v1/project/get", {
  schema: ProjectView,
  reactivityKeys: projectsReactivityKeys,
});

export const createProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/create"),
  {
    schema: Project,
    reactivityKeys: projectsReactivityKeys,
  }
);

export const updateProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/update"),
  {
    schema: Project,
    reactivityKeys: projectsReactivityKeys,
  }
);

export const archiveProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/archive"),
  { schema: Project, reactivityKeys: projectsReactivityKeys }
);

export const unarchiveProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/unarchive"),
  { schema: Project, reactivityKeys: projectsReactivityKeys }
);

export const deleteProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/delete"),
  {
    schema: Schema.Void,
    reactivityKeys: projectsReactivityKeys,
  }
);

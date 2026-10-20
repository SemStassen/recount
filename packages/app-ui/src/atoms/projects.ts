import { ProjectIntegration } from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
import type { WorkspaceId } from "@recount/kernel";
import { Duration, Schema } from "effect";

import { acknowledge, removeById, upsertById } from "./acknowledged-query.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const ProjectView = Schema.Struct({
  ...Project.fields,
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

/** A saved Project keeps the integration link only the view reads; a new one has none. */
const savedProject = {
  schema: Project,
  reactivityKeys: projectsReactivityKeys,
  acknowledge: ({
    workspaceId,
    value,
  }: {
    readonly workspaceId: WorkspaceId;
    readonly value: Project;
  }) => [
    acknowledge(
      listProjectsQuery(workspaceId),
      upsertById(value.id, (existing) => ({
        externalProject: null,
        ...existing,
        ...value,
      }))
    ),
    acknowledge(getProjectQuery(workspaceId, { id: value.id }), (existing) => ({
      ...existing,
      ...value,
    })),
  ],
};

export const createProjectMutation = workspaceMutation(
  "v1/project/create",
  savedProject
);

export const updateProjectMutation = workspaceMutation(
  "v1/project/update",
  savedProject
);

export const deleteProjectMutation = workspaceMutation("v1/project/delete", {
  schema: Schema.Void,
  reactivityKeys: projectsReactivityKeys,
  acknowledge: ({ workspaceId, payload }) => [
    acknowledge(listProjectsQuery(workspaceId), removeById(payload.id)),
  ],
});

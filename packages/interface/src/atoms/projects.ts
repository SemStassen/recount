import { ProjectIntegration } from "@recount/modules/integrations";
import { Project } from "@recount/modules/project";
import { Duration, Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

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

export const createProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/create"),
  {
    schema: Project,
  }
);

export const updateProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/update"),
  {
    schema: Project,
  }
);

export const deleteProjectMutation = workspaceMutation(
  AppRpcClient.mutation("v1/project/delete"),
  {
    schema: Schema.Void,
  }
);

export const listProjectsQuery = workspaceQuery("v1/project/list", {
  schema: Schema.Array(ProjectView),
  idleTTL: Duration.seconds(30),
});

export const getProjectQuery = workspaceQuery("v1/project/get", {
  schema: ProjectView,
});

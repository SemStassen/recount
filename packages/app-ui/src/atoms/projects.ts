import { ProjectIntegration } from "@recount/domain/integrations";
import { Project } from "@recount/domain/project";
import type { WorkspaceId } from "@recount/kernel";
import { Duration, Schema } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/rpc-client.ts";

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

/**
 * One read-only project index per Workspace, shared by catalog consumers.
 * Projects only label entries, so the index stays empty while the catalog loads or fails.
 */
export const projectsByIdAtom = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make((get): ReadonlyMap<string, ProjectView> => {
    const projects = get(listProjectsQuery(workspaceId)).pipe(
      AsyncResult.getOrElse(() => [])
    );

    return new Map(projects.map((project) => [project.id, project]));
  })
);

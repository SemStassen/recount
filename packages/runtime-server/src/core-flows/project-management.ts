import { Authorization, Permissions } from "@recount/authorization";
import type { WorkspaceId, WorkspaceRole } from "@recount/core";
import {
  ArchiveProject,
  CreateProject,
  ProjectCommands,
  RestoreProject,
  UpdateProject,
} from "@recount/project";
import { Context, Effect, Layer } from "effect";

import { makeCommandHandler } from "../command-handler";
import { ProjectQueries } from "../project/project-queries";

interface ProjectFlowParams {
  readonly workspaceId: WorkspaceId;
  readonly role: WorkspaceRole;
}

interface ProjectMutationParams extends ProjectFlowParams {
  readonly payload: unknown;
}

export class ProjectManagementFlows extends Context.Service<ProjectManagementFlows>()(
  "@recount/runtime-server/ProjectManagementFlows",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const commands = yield* ProjectCommands;
      const queries = yield* ProjectQueries;
      const handle = yield* makeCommandHandler;
      const requireManagement = (role: WorkspaceRole) =>
        authorization.require({
          permission: Permissions.Project.Manage,
          role,
        });

      return {
        listAvailableProjects: ({ workspaceId, role }: ProjectFlowParams) =>
          authorization
            .require({
              permission: Permissions.Project.View,
              role,
            })
            .pipe(Effect.andThen(queries.available({ workspaceId }))),
        listAllProjects: ({ workspaceId, role }: ProjectFlowParams) =>
          requireManagement(role).pipe(
            Effect.andThen(queries.all({ workspaceId }))
          ),
        createProject: ({
          workspaceId,
          role,
          payload,
        }: ProjectMutationParams) =>
          handle(
            CreateProject.Command,
            () => requireManagement(role),
            () => Effect.void,
            (command) => commands.create({ workspaceId, command })
          )(payload),
        updateProject: ({
          workspaceId,
          role,
          payload,
        }: ProjectMutationParams) =>
          handle(
            UpdateProject.Command,
            () => requireManagement(role),
            () => Effect.void,
            (command) => commands.update({ workspaceId, command })
          )(payload),
        archiveProject: ({
          workspaceId,
          role,
          payload,
        }: ProjectMutationParams) =>
          handle(
            ArchiveProject.Command,
            () => requireManagement(role),
            () => Effect.void,
            (command) => commands.archive({ workspaceId, command })
          )(payload),
        restoreProject: ({
          workspaceId,
          role,
          payload,
        }: ProjectMutationParams) =>
          handle(
            RestoreProject.Command,
            () => requireManagement(role),
            () => Effect.void,
            (command) => commands.restore({ workspaceId, command })
          )(payload),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    ProjectManagementFlows,
    ProjectManagementFlows.make
  ).pipe(Layer.provide(Authorization.layer));
}

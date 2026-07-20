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
import { layer as projectRepositoryLayer } from "./project-repository.layer";

interface ProjectMutationParams {
  readonly workspaceId: WorkspaceId;
  readonly role: WorkspaceRole;
  readonly payload: unknown;
}

export class ProjectMutations extends Context.Service<ProjectMutations>()(
  "@recount/runtime-server/ProjectMutations",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const commands = yield* ProjectCommands;
      const handle = yield* makeCommandHandler;
      const requireManagement = (role: WorkspaceRole) =>
        authorization.require({
          permission: Permissions.Project.Manage,
          role,
        });

      return {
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
    ProjectMutations,
    ProjectMutations.make
  ).pipe(
    Layer.provide(Layer.mergeAll(Authorization.layer, ProjectCommands.layer))
  );

  static readonly layerPostgres = ProjectMutations.layer.pipe(
    Layer.provide(projectRepositoryLayer)
  );
}

import { NonEmptyTrimmedString, ProjectId } from "@recount/core";
import type { RepositoryError, WorkspaceId } from "@recount/core";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { Model } from "effect/unstable/schema";

import { Project } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";
import { ProjectRepository } from "./project-repository.service";

type ProjectWrite<E> = Effect.Effect<Project, E | RepositoryError>;

export const CreateProject = {
  Input: Schema.Struct({
    projectId: Schema.optionalKey(ProjectId),
    name: NonEmptyTrimmedString,
    isBillable: Schema.optionalKey(Schema.Boolean),
  }),

  Command: Schema.Struct({
    projectId: Model.UuidV7WithGenerate(ProjectId),
    name: NonEmptyTrimmedString,
    isBillable: Schema.optionalKey(Schema.Boolean),
  }),
} as const;

export const UpdateProject = {
  Command: Schema.Struct({
    projectId: ProjectId,
    patch: Schema.Struct({
      name: Schema.optionalKey(NonEmptyTrimmedString),
      isBillable: Schema.optionalKey(Schema.Boolean),
    }),
  }),
} as const;

export const ArchiveProject = {
  Command: Schema.Struct({
    projectId: ProjectId,
  }),
} as const;

export const RestoreProject = {
  Command: Schema.Struct({
    projectId: ProjectId,
  }),
} as const;

interface ProjectCommandsShape {
  readonly create: (params: {
    readonly workspaceId: WorkspaceId;
    readonly command: typeof CreateProject.Command.Type;
  }) => ProjectWrite<ProjectAlreadyExistsError>;
  readonly update: (params: {
    readonly workspaceId: WorkspaceId;
    readonly command: typeof UpdateProject.Command.Type;
  }) => ProjectWrite<ProjectNotFoundError>;
  readonly archive: (params: {
    readonly workspaceId: WorkspaceId;
    readonly command: typeof ArchiveProject.Command.Type;
  }) => ProjectWrite<ProjectNotFoundError>;
  readonly restore: (params: {
    readonly workspaceId: WorkspaceId;
    readonly command: typeof RestoreProject.Command.Type;
  }) => ProjectWrite<ProjectNotFoundError>;
}

export class ProjectCommands extends Context.Service<
  ProjectCommands,
  ProjectCommandsShape
>()("@recount/project/ProjectCommands") {
  static readonly make = Effect.gen(function* () {
    const projectRepo = yield* ProjectRepository;

    return ProjectCommands.of({
      create: ({ workspaceId, command }) =>
        projectRepo.insert({
          workspaceId,
          project: Project.makeNew({
            id: command.projectId,
            workspaceId,
            name: command.name,
            isBillable: command.isBillable,
          }),
        }),
      update: ({ workspaceId, command }) =>
        Effect.gen(function* () {
          const project = yield* projectRepo.get({
            workspaceId,
            projectId: command.projectId,
          });

          const { patch } = command;
          if (Object.values(patch).every((value) => value === undefined)) {
            return project;
          }

          return yield* projectRepo.update({
            workspaceId,
            projectId: command.projectId,
            patch: Project.patch.make(patch),
          });
        }),
      archive: ({ workspaceId, command }) =>
        Effect.gen(function* () {
          const project = yield* projectRepo.get({
            workspaceId,
            projectId: command.projectId,
          });

          if (Project.isArchived(project)) {
            return project;
          }

          const archivedAt = yield* DateTime.now;
          return yield* projectRepo.update({
            workspaceId,
            projectId: command.projectId,
            patch: Project.patch.make({ archivedAt }),
          });
        }),
      restore: ({ workspaceId, command }) =>
        Effect.gen(function* () {
          const project = yield* projectRepo.get({
            workspaceId,
            projectId: command.projectId,
          });

          if (!Project.isArchived(project)) {
            return project;
          }

          return yield* projectRepo.update({
            workspaceId,
            projectId: command.projectId,
            patch: Project.patch.make({ archivedAt: null }),
          });
        }),
    });
  });

  static readonly layer = Layer.effect(ProjectCommands, ProjectCommands.make);
}

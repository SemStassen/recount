import { NonEmptyTrimmedString, ProjectId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { Model } from "effect/unstable/schema";

import { Project } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";
import type { ProjectScope } from "./project-repository.service";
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
    readonly command: typeof CreateProject.Command.Type;
    readonly scope: ProjectScope;
  }) => ProjectWrite<ProjectAlreadyExistsError>;
  readonly update: (params: {
    readonly command: typeof UpdateProject.Command.Type;
    readonly scope: ProjectScope;
  }) => ProjectWrite<ProjectNotFoundError>;
  readonly archive: (params: {
    readonly command: typeof ArchiveProject.Command.Type;
    readonly scope: ProjectScope;
  }) => ProjectWrite<ProjectNotFoundError>;
  readonly restore: (params: {
    readonly command: typeof RestoreProject.Command.Type;
    readonly scope: ProjectScope;
  }) => ProjectWrite<ProjectNotFoundError>;
}

export class ProjectCommands extends Context.Service<
  ProjectCommands,
  ProjectCommandsShape
>()("@recount/project/ProjectCommands") {
  static readonly make = Effect.gen(function* () {
    const projectRepo = yield* ProjectRepository;

    return ProjectCommands.of({
      create: ({ command, scope }) =>
        projectRepo.insert({
          project: Project.makeNew({
            id: command.projectId,
            workspaceId: scope.workspaceId,
            name: command.name,
            isBillable: command.isBillable,
          }),
        }),
      update: ({ command, scope }) =>
        Effect.gen(function* () {
          const project = yield* projectRepo.get({
            scope,
            projectId: command.projectId,
          });

          const { patch } = command;
          if (Object.values(patch).every((value) => value === undefined)) {
            return project;
          }

          return yield* projectRepo.update({
            scope,
            projectId: command.projectId,
            patch: Project.patch.make(patch),
          });
        }),
      archive: ({ command, scope }) =>
        Effect.gen(function* () {
          const project = yield* projectRepo.get({
            scope,
            projectId: command.projectId,
          });

          if (Project.isArchived(project)) {
            return project;
          }

          const archivedAt = yield* DateTime.now;
          return yield* projectRepo.update({
            scope,
            projectId: command.projectId,
            patch: Project.patch.make({ archivedAt }),
          });
        }),
      restore: ({ command, scope }) =>
        Effect.gen(function* () {
          const project = yield* projectRepo.get({
            scope,
            projectId: command.projectId,
          });

          if (!Project.isArchived(project)) {
            return project;
          }

          return yield* projectRepo.update({
            scope,
            projectId: command.projectId,
            patch: Project.patch.make({ archivedAt: null }),
          });
        }),
    });
  });

  static readonly layer = Layer.effect(ProjectCommands, ProjectCommands.make);
}

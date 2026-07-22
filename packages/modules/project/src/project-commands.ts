import { NonEmptyTrimmedString, ProjectId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, Effect, Layer, Schema } from "effect";

import { Project, ProjectCreate, ProjectUpdate } from "./project";
import type { ProjectScope } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";
import { ProjectRepository } from "./project-repository.service";

type ProjectWrite<E> = Effect.Effect<Project, E | RepositoryError>;

export const CreateProject = {
  Input: Schema.Struct({
    id: Schema.optionalKey(ProjectId),
    name: NonEmptyTrimmedString,
    isBillable: Schema.optionalKey(Schema.Boolean),
  }),
  Command: ProjectCreate,
} as const;

export const UpdateProject = {
  Command: Schema.Struct({
    projectId: ProjectId,
    patch: ProjectUpdate,
  }),
} as const;

interface ProjectCommandsShape {
  readonly create: (params: {
    readonly scope: ProjectScope;
    readonly command: typeof CreateProject.Command.Type;
  }) => ProjectWrite<ProjectAlreadyExistsError>;
  readonly update: (params: {
    readonly scope: ProjectScope;
    readonly command: typeof UpdateProject.Command.Type;
  }) => ProjectWrite<ProjectNotFoundError>;
}

export class ProjectCommands extends Context.Service<
  ProjectCommands,
  ProjectCommandsShape
>()("@recount/project/ProjectCommands") {
  static readonly make = Effect.gen(function* () {
    const projectRepo = yield* ProjectRepository;

    return ProjectCommands.of({
      create: ({ scope, command }) =>
        projectRepo.insert({
          scope,
          project: Project.create(scope, command),
        }),
      update: ({ scope, command }) =>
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
            patch,
          });
        }),
    });
  });

  static readonly layer = Layer.effect(ProjectCommands, ProjectCommands.make);
}

import { NonEmptyTrimmedString, ProjectId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, Effect, Layer, Option, Schema } from "effect";

import { Project } from "./project";
import type { ProjectAlreadyExistsError } from "./project-errors";
import { ProjectNotFoundError } from "./project-errors";
import { ProjectRepository } from "./project-repository.service";

export const CreateProject = {
  Input: Schema.Struct({
    id: Schema.optionalKey(ProjectId),
    name: NonEmptyTrimmedString,
    isBillable: Schema.optionalKey(Schema.Boolean),
  }),
  Command: Project.Create,
} as const;

export const UpdateProject = {
  Command: Schema.Struct({
    projectId: ProjectId,
    patch: Project.Update,
  }),
} as const;

interface ProjectCommandsShape {
  readonly create: (params: {
    readonly scope: Project.Scope;
    readonly command: typeof CreateProject.Command.Type;
  }) => Effect.Effect<
    Project.Type,
    ProjectAlreadyExistsError | RepositoryError
  >;
  readonly update: (params: {
    readonly scope: Project.Scope;
    readonly command: typeof UpdateProject.Command.Type;
  }) => Effect.Effect<Project.Type, ProjectNotFoundError | RepositoryError>;
}

export class ProjectCommands extends Context.Service<
  ProjectCommands,
  ProjectCommandsShape
>()("@recount/project/ProjectCommands") {
  static readonly layer = Layer.effect(
    ProjectCommands,
    Effect.gen(function* () {
      const projectRepo = yield* ProjectRepository;

      return ProjectCommands.of({
        create: Effect.fn("ProjectCommands.create")(function* ({
          scope,
          command,
        }) {
          return yield* projectRepo.insert({
            scope,
            project: Project.create(scope, command),
          });
        }),
        update: Effect.fn("ProjectCommands.update")(function* ({
          scope,
          command,
        }) {
          const maybeProject = yield* projectRepo.findById({
            scope,
            projectId: command.projectId,
          });
          if (Option.isNone(maybeProject)) {
            return yield* Effect.fail(
              new ProjectNotFoundError({ projectId: command.projectId })
            );
          }
          const project = maybeProject.value;

          const { patch } = command;
          if (Object.values(patch).every((value) => value === undefined)) {
            return project;
          }

          const updated = Project.update(project, patch);

          return yield* projectRepo.update({
            scope,
            project: updated,
          });
        }),
      });
    })
  );
}

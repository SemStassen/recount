import { NonEmptyTrimmedString, ProjectId } from "@recount/kernel";
import type { RepositoryError } from "@recount/kernel";
import { Context, Effect, Layer, Option, Schema } from "effect";

import type { ProjectAlreadyExistsError } from "./project-errors.ts";
import { ProjectNotFoundError } from "./project-errors.ts";
import { ProjectRepository } from "./project-repository.ts";
import type { Project, ProjectScope } from "./project.ts";
import {
  createProject,
  ProjectCreate,
  ProjectUpdate,
  updateProject,
} from "./project.ts";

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
  }) => Effect.Effect<
    Project,
    ProjectAlreadyExistsError | RepositoryError.Unexpected
  >;
  readonly update: (params: {
    readonly scope: ProjectScope;
    readonly command: typeof UpdateProject.Command.Type;
  }) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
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
            project: createProject(scope, command),
          });
        }),
        update: Effect.fn("ProjectCommands.update")(function* ({
          scope,
          command,
        }) {
          const project = yield* projectRepo
            .findById({
              scope,
              projectId: command.projectId,
            })
            .pipe(
              Effect.flatMap(
                Option.match({
                  onNone: () =>
                    Effect.fail(
                      new ProjectNotFoundError({ projectId: command.projectId })
                    ),
                  onSome: Effect.succeed,
                })
              )
            );

          const { patch } = command;
          if (Object.values(patch).every((value) => value === undefined)) {
            return project;
          }

          const updated = updateProject(project, patch);

          return yield* projectRepo.update({
            scope,
            project: updated,
          });
        }),
      });
    })
  );
}

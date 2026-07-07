import type { RepositoryError, WorkspaceId } from "@recount/core";
import { Context, Effect, Layer, Schema } from "effect";

import { ProjectRepository } from "./project-repository.service";
import { makeProjectEntity } from "./project.domain";
import type { Project } from "./project.entity";

export class ProjectValidationError extends Schema.TaggedErrorClass<ProjectValidationError>()(
  "project/ProjectValidationError",
  {
    cause: Schema.Unknown,
  }
) {}

interface ProjectModuleShape {
  readonly createMany: (params: {
    workspaceId: WorkspaceId;
    projects: ReadonlyArray<typeof Project.create.Type>;
  }) => Effect.Effect<
    ReadonlyArray<typeof Project.entity.Type>,
    RepositoryError | ProjectValidationError
  >;
}

export class ProjectModule extends Context.Service<
  ProjectModule,
  ProjectModuleShape
>()("@recount/project/ProjectModule") {
  static readonly layer = Layer.effect(
    ProjectModule,
    Effect.gen(function* () {
      const projectRepo = yield* ProjectRepository;

      return ProjectModule.of({
        createMany: Effect.fn("projectModule.createMany")(
          function* (params) {
            /* oxlint-disable-next-line unicorn/no-array-method-this-argument */
            const projects = yield* Effect.forEach(params.projects, (project) =>
              makeProjectEntity({
                workspaceId: params.workspaceId,
                project,
              })
            );

            return yield* projectRepo.insertMany(projects);
          },
          Effect.catchTags({
            SchemaError: (e) =>
              Effect.fail(new ProjectValidationError({ cause: e })),
          })
        ),
      });
    })
  );
}

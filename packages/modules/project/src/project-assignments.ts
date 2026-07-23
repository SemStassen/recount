import type { RepositoryError } from "@recount/core";
import { Context, Effect, Layer } from "effect";

import type { Project } from "./project";
import type { ProjectNotFoundError } from "./project-errors";
import { ProjectRepository } from "./project-repository.service";

interface ProjectAssignmentsShape {
  readonly require: (params: {
    readonly scope: Project.Scope;
    readonly projectId: Project.Type["id"];
  }) => Effect.Effect<void, ProjectNotFoundError | RepositoryError>;
}

export class ProjectAssignments extends Context.Service<
  ProjectAssignments,
  ProjectAssignmentsShape
>()("@recount/project/ProjectAssignments") {
  static readonly layer = Layer.effect(
    ProjectAssignments,
    Effect.gen(function* () {
      const projectRepository = yield* ProjectRepository;

      return ProjectAssignments.of({
        require: Effect.fn("ProjectAssignments.require")(function* (params) {
          yield* projectRepository.get(params);
        }),
      });
    })
  );
}

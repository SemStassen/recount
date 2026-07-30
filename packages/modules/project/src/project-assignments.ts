import type { RepositoryError } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

import type { Project, ProjectScope } from "./project";
import { ProjectNotFoundError } from "./project-errors";
import { ProjectRepository } from "./project-repository.service";

interface ProjectAssignmentsShape {
  readonly require: (params: {
    readonly scope: ProjectScope;
    readonly projectId: Project["id"];
  }) => Effect.Effect<void, ProjectNotFoundError | RepositoryError.Unexpected>;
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
          const maybeProject = yield* projectRepository.findById(params);
          yield* Option.match(maybeProject, {
            onNone: () =>
              Effect.fail(
                new ProjectNotFoundError({ projectId: params.projectId })
              ),
            onSome: () => Effect.void,
          });
        }),
      });
    })
  );
}

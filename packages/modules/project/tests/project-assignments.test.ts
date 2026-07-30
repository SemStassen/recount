import { assert, describe, it } from "@effect/vitest";
import { ProjectId, RepositoryError, WorkspaceId } from "@recount/kernel";
import {
  Project,
  ProjectAssignments,
  ProjectNotFoundError,
  ProjectRepository,
} from "@recount/project";
import { Effect, Layer, Option, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-100000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-100000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-100000000003");
const project = Project.make({
  id: projectId,
  workspaceId,
  name: "Internal",
  isBillable: false,
});

const makeLayer = (projects: ReadonlyArray<Project>) => {
  const repository = ProjectRepository.of({
    findById: ({ scope, projectId: requestedId }) => {
      const maybeProject = projects.find(
        (candidate) =>
          candidate.id === requestedId &&
          candidate.workspaceId === scope.workspaceId
      );
      return Effect.succeed(Option.fromNullishOr(maybeProject));
    },
    insert: () =>
      Effect.fail(
        new RepositoryError.Unexpected({ cause: "Unexpected insert" })
      ),
    update: () =>
      Effect.fail(
        new RepositoryError.Unexpected({ cause: "Unexpected update" })
      ),
  });

  return ProjectAssignments.layer.pipe(
    Layer.provide(Layer.succeed(ProjectRepository, repository))
  );
};

describe("ProjectAssignments", () => {
  it.effect(
    "requires a Project in the requested Workspace without returning it",
    () =>
      Effect.gen(function* () {
        const assignments = yield* ProjectAssignments;
        const result = yield* assignments.require({
          scope: { workspaceId },
          projectId,
        });

        assert.isUndefined(result);
      }).pipe(Effect.provide(makeLayer([project])))
  );

  it.effect("does not disclose missing or foreign Projects", () =>
    Effect.gen(function* () {
      const foreignProject = Project.make({
        ...project,
        workspaceId: otherWorkspaceId,
      });

      for (const projects of [[], [foreignProject]] as const) {
        const result = yield* Effect.gen(function* () {
          const assignments = yield* ProjectAssignments;
          return yield* assignments.require({
            scope: { workspaceId },
            projectId,
          });
        }).pipe(Effect.provide(makeLayer(projects)), Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
          assert.strictEqual(result.failure.projectId, projectId);
        }
      }
    })
  );
});

import { assert, describe, it } from "@effect/vitest";
import { ProjectId, RepositoryError, WorkspaceId } from "@recount/core";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
  ProjectUpdate,
} from "@recount/project";
import { Effect, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-100000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-100000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-100000000003");
const scope = { workspaceId } as const;
const otherScope = { workspaceId: otherWorkspaceId } as const;

export interface ProjectRepositoryHarness {
  readonly repository: ProjectRepository["Service"];
  readonly projects: Effect.Effect<ReadonlyArray<Project>>;
}

export type MakeProjectRepositoryHarness = (
  initial: ReadonlyArray<Project>
) => Effect.Effect<ProjectRepositoryHarness>;

const makeProject = (params: {
  readonly workspaceId: Project["workspaceId"];
  readonly name: string;
}) =>
  decode(Project)({
    id: projectId,
    workspaceId: params.workspaceId,
    name: params.name,
    isBillable: false,
  });

export const projectRepositoryContract = (
  label: string,
  makeHarness: MakeProjectRepositoryHarness
) => {
  describe(`ProjectRepository contract: ${label}`, () => {
    it.effect("requires scoped retrieval", () =>
      Effect.gen(function* () {
        const existing = makeProject({ workspaceId, name: "Existing" });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const found = yield* repository.get({ scope, projectId });
        const missing = yield* repository
          .get({ scope: otherScope, projectId })
          .pipe(Effect.result);

        assert.strictEqual(found, existing);
        assert.isTrue(Result.isFailure(missing));
        if (Result.isFailure(missing)) {
          assert.instanceOf(missing.failure, ProjectNotFoundError);
        }
      })
    );

    it.effect("enforces globally stable Project identity", () =>
      Effect.gen(function* () {
        const existing = makeProject({
          workspaceId: otherWorkspaceId,
          name: "Existing",
        });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const duplicate = makeProject({ workspaceId, name: "Duplicate" });
        const result = yield* repository
          .insert({ scope, project: duplicate })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectAlreadyExistsError);
        }
      })
    );

    it.effect("rejects inserts outside the explicit Workspace", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([]);
        const repository = ProjectRepository.of(harness.repository);
        const foreign = makeProject({
          workspaceId: otherWorkspaceId,
          name: "Foreign",
        });
        const result = yield* repository
          .insert({ scope, project: foreign })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, RepositoryError);
        }
      })
    );

    it.effect("applies sparse patches without replacing absent fields", () =>
      Effect.gen(function* () {
        const existing = makeProject({ workspaceId, name: "Existing" });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const updated = yield* repository.update({
          scope,
          projectId,
          patch: ProjectUpdate.make({ isBillable: true }),
        });

        assert.strictEqual(updated.name, "Existing");
        assert.isTrue(updated.isBillable);
        assert.deepStrictEqual(yield* harness.projects, [updated]);
      })
    );

    it.effect("fails scoped updates without changing a foreign Project", () =>
      Effect.gen(function* () {
        const foreign = makeProject({
          workspaceId: otherWorkspaceId,
          name: "Foreign",
        });
        const harness = yield* makeHarness([foreign]);
        const repository = ProjectRepository.of(harness.repository);
        const result = yield* repository
          .update({
            scope,
            projectId,
            patch: ProjectUpdate.make({ isBillable: true }),
          })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
        assert.deepStrictEqual(yield* harness.projects, [foreign]);
      })
    );
  });
};

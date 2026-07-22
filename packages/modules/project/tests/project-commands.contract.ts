import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import {
  CreateProject,
  Project,
  ProjectAlreadyExistsError,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  UpdateProject,
} from "@recount/project";
import { Effect, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-200000000001");
const scope = { workspaceId } as const;
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-200000000002");
export interface ProjectCommandsHarness {
  readonly repository: ProjectRepository["Service"];
  readonly projects: Effect.Effect<ReadonlyArray<Project>>;
}

export type MakeProjectCommandsHarness = (
  initial: ReadonlyArray<Project>
) => Effect.Effect<ProjectCommandsHarness>;

const makeProject = (input: {
  readonly name?: string;
  readonly isBillable?: boolean;
}) =>
  decode(Project)({
    id: projectId,
    workspaceId,
    name: input.name ?? "Internal",
    isBillable: input.isBillable ?? false,
  });

const makeCommands = (repository: ProjectRepository["Service"]) =>
  ProjectCommands.make.pipe(
    Effect.provideService(ProjectRepository, repository)
  );

export const projectCommandsContract = (
  label: string,
  makeHarness: MakeProjectCommandsHarness
) => {
  describe(`ProjectCommands contract: ${label}`, () => {
    it.effect("creates a Project from one stable command", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* CreateProject.Command.makeEffect({
          id: projectId,
          name: "Internal",
        });

        const created = yield* commands.create({ scope, command });

        assert.strictEqual(created.id, projectId);
        assert.strictEqual(created.workspaceId, workspaceId);
        assert.strictEqual(created.name, "Internal");
        assert.isFalse(created.isBillable);
        assert.deepStrictEqual(yield* harness.projects, [created]);
      })
    );

    it.effect("updates only requested fields without changing identity", () =>
      Effect.gen(function* () {
        const existing = makeProject({});
        const harness = yield* makeHarness([existing]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Client work", isBillable: true },
        });

        const updated = yield* commands.update({ scope, command });

        assert.strictEqual(updated.id, existing.id);
        assert.strictEqual(updated.workspaceId, existing.workspaceId);
        assert.strictEqual(updated.name, "Client work");
        assert.isTrue(updated.isBillable);
        assert.deepStrictEqual(yield* harness.projects, [updated]);
      })
    );

    it.effect("preserves duplicate and missing Project errors", () =>
      Effect.gen(function* () {
        const duplicateHarness = yield* makeHarness([makeProject({})]);
        const duplicateCommands = yield* makeCommands(
          duplicateHarness.repository
        );
        const create = yield* CreateProject.Command.makeEffect({
          id: projectId,
          name: "Duplicate",
        });
        const duplicate = yield* duplicateCommands
          .create({ scope, command: create })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(duplicate));
        if (Result.isFailure(duplicate)) {
          assert.instanceOf(duplicate.failure, ProjectAlreadyExistsError);
        }

        const missingHarness = yield* makeHarness([]);
        const missingCommands = yield* makeCommands(missingHarness.repository);
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Missing" },
        });
        const missing = yield* missingCommands
          .update({ scope, command: update })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(missing));
        if (Result.isFailure(missing)) {
          assert.instanceOf(missing.failure, ProjectNotFoundError);
        }
      })
    );
  });
};

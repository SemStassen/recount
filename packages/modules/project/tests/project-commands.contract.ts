import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import {
  ArchiveProject,
  CreateProject,
  Project,
  ProjectAlreadyExistsError,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  RestoreProject,
  UpdateProject,
} from "@recount/project";
import { DateTime, Effect, Result, Schema } from "effect";
import * as TestClock from "effect/testing/TestClock";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-200000000001");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-200000000002");
const archiveTime = Date.parse("2026-07-17T12:00:00Z");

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
  readonly archivedAt?: Project["archivedAt"];
}) =>
  Project.make({
    id: projectId,
    workspaceId,
    name: input.name ?? "Internal",
    isBillable: input.isBillable ?? false,
    archivedAt: input.archivedAt ?? null,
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
    it.effect("creates an active Project from one stable command", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Internal",
        });

        const created = yield* commands.create({ workspaceId, command });

        assert.strictEqual(created.id, projectId);
        assert.strictEqual(created.workspaceId, workspaceId);
        assert.strictEqual(created.name, "Internal");
        assert.isFalse(created.isBillable);
        assert.isTrue(Project.isAvailableForAssignment(created));
        assert.deepStrictEqual(yield* harness.projects, [created]);
      })
    );

    it.effect("updates only requested fields without changing lifecycle", () =>
      Effect.gen(function* () {
        const archivedAt = DateTime.makeUnsafe("2026-07-14T12:00:00Z");
        const existing = makeProject({ archivedAt });
        const harness = yield* makeHarness([existing]);
        const commands = yield* makeCommands(harness.repository);
        const command = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Client work", isBillable: true },
        });

        const updated = yield* commands.update({ workspaceId, command });

        assert.strictEqual(updated.name, "Client work");
        assert.isTrue(updated.isBillable);
        assert.deepStrictEqual(updated.archivedAt, archivedAt);
        assert.deepStrictEqual(yield* harness.projects, [updated]);
      })
    );

    it.effect("archives with the execution clock and restores", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(archiveTime);
        const harness = yield* makeHarness([makeProject({})]);
        const commands = yield* makeCommands(harness.repository);
        const archive = yield* ArchiveProject.Command.makeEffect({
          projectId,
        });

        const archived = yield* commands.archive({
          workspaceId,
          command: archive,
        });

        assert.isNotNull(archived.archivedAt);
        if (archived.archivedAt !== null) {
          assert.strictEqual(
            DateTime.toDateUtc(archived.archivedAt).getTime(),
            archiveTime
          );
        }

        const restore = yield* RestoreProject.Command.makeEffect({
          projectId,
        });
        const restored = yield* commands.restore({
          workspaceId,
          command: restore,
        });

        assert.isNull(restored.archivedAt);
        assert.deepStrictEqual(yield* harness.projects, [restored]);
      })
    );

    it.effect(
      "returns current state for already-satisfied lifecycle commands",
      () =>
        Effect.gen(function* () {
          const archived = makeProject({
            archivedAt: DateTime.makeUnsafe("2026-07-14T12:00:00Z"),
          });
          const archivedHarness = yield* makeHarness([archived]);
          const archivedCommands = yield* makeCommands(
            archivedHarness.repository
          );
          const archive = yield* ArchiveProject.Command.makeEffect({
            projectId,
          });
          const archiveResult = yield* archivedCommands.archive({
            workspaceId,
            command: archive,
          });

          const active = makeProject({});
          const activeHarness = yield* makeHarness([active]);
          const activeCommands = yield* makeCommands(activeHarness.repository);
          const restore = yield* RestoreProject.Command.makeEffect({
            projectId,
          });
          const restoreResult = yield* activeCommands.restore({
            workspaceId,
            command: restore,
          });

          assert.deepStrictEqual(archiveResult, archived);
          assert.deepStrictEqual(restoreResult, active);
          assert.deepStrictEqual(yield* archivedHarness.projects, [archived]);
          assert.deepStrictEqual(yield* activeHarness.projects, [active]);
        })
    );

    it.effect("preserves duplicate and missing Project errors", () =>
      Effect.gen(function* () {
        const duplicateHarness = yield* makeHarness([makeProject({})]);
        const duplicateCommands = yield* makeCommands(
          duplicateHarness.repository
        );
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Duplicate",
        });
        const duplicate = yield* duplicateCommands
          .create({ workspaceId, command: create })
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
          .update({ workspaceId, command: update })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(missing));
        if (Result.isFailure(missing)) {
          assert.instanceOf(missing.failure, ProjectNotFoundError);
        }
      })
    );
  });
};

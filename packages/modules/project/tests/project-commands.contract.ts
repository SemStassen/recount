import { assert, describe, it } from "@effect/vitest";
import type { Project, ProjectRepository } from "@recount/project";
import {
  CreateProject,
  ProjectAlreadyExistsError,
  ProjectCommands,
  ProjectNotFoundError,
  UpdateProject,
} from "@recount/project";
import { Effect, Option } from "effect";

import {
  makeProjectFixture,
  makeProjectFixtures,
  makeProjectTestLayer,
} from "./project-test-support";

const fixtures = makeProjectFixtures();
const { workspaceId, scope, projectId } = fixtures;
export interface ProjectCommandsHarness {
  readonly repository: ProjectRepository["Service"];
}

export type MakeProjectCommandsHarness = (
  initial: ReadonlyArray<Project.Type>
) => Effect.Effect<ProjectCommandsHarness>;

const makeCommands = (repository: ProjectRepository["Service"]) =>
  ProjectCommands.pipe(Effect.provide(makeProjectTestLayer(repository)));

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
        assert.strictEqual(
          Option.getOrThrow(
            yield* harness.repository.findById({ scope, projectId })
          ),
          created
        );
      })
    );

    it.effect("updates only requested fields without changing identity", () =>
      Effect.gen(function* () {
        const existing = makeProjectFixture(fixtures);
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
        assert.strictEqual(
          Option.getOrThrow(
            yield* harness.repository.findById({ scope, projectId })
          ),
          updated
        );
      })
    );

    it.effect("preserves duplicate and missing Project errors", () =>
      Effect.gen(function* () {
        const duplicateHarness = yield* makeHarness([
          makeProjectFixture(fixtures),
        ]);
        const duplicateCommands = yield* makeCommands(
          duplicateHarness.repository
        );
        const create = yield* CreateProject.Command.makeEffect({
          id: projectId,
          name: "Duplicate",
        });
        const duplicate = yield* duplicateCommands
          .create({ scope, command: create })
          .pipe(Effect.flip);

        assert.instanceOf(duplicate, ProjectAlreadyExistsError);

        const missingHarness = yield* makeHarness([]);
        const missingCommands = yield* makeCommands(missingHarness.repository);
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Missing" },
        });
        const missing = yield* missingCommands
          .update({ scope, command: update })
          .pipe(Effect.flip);

        assert.instanceOf(missing, ProjectNotFoundError);
      })
    );
  });
};

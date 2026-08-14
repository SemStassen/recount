import { assert, describe, it } from "@effect/vitest";
import { RepositoryError } from "@recount/kernel";
import {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
  updateProject,
} from "@recount/project";
import type { Project } from "@recount/project";
import { Effect, Option } from "effect";

import {
  makeProjectFixture,
  makeProjectFixtures,
} from "./project-test-support.ts";

const fixtures = makeProjectFixtures();
const { otherWorkspaceId, projectId, scope } = fixtures;
const otherScope = { workspaceId: otherWorkspaceId } as const;

export interface ProjectRepositoryHarness {
  readonly repository: ProjectRepository["Service"];
}

export type MakeProjectRepositoryHarness = (
  initial: ReadonlyArray<Project>
) => Effect.Effect<ProjectRepositoryHarness>;

export const projectRepositoryContract = (
  label: string,
  makeHarness: MakeProjectRepositoryHarness
) => {
  describe(`ProjectRepository contract: ${label}`, () => {
    it.effect("finds Projects within the requested scope", () =>
      Effect.gen(function* () {
        const existing = makeProjectFixture(fixtures, { name: "Existing" });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const maybeProject = yield* repository.findById({ scope, projectId });
        const maybeMissingProject = yield* repository.findById({
          scope: otherScope,
          projectId,
        });

        assert.deepStrictEqual(maybeProject, Option.some(existing));
        assert.deepStrictEqual(maybeMissingProject, Option.none());
      })
    );

    it.effect("enforces globally stable Project identity", () =>
      Effect.gen(function* () {
        const existing = makeProjectFixture(fixtures, {
          workspaceId: otherWorkspaceId,
          name: "Existing",
        });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const duplicate = makeProjectFixture(fixtures, { name: "Duplicate" });
        const error = yield* repository
          .insert({ scope, project: duplicate })
          .pipe(Effect.flip);

        assert.instanceOf(error, ProjectAlreadyExistsError);
      })
    );

    it.effect("rejects inserts outside the explicit Workspace", () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness([]);
        const repository = ProjectRepository.of(harness.repository);
        const foreign = makeProjectFixture(fixtures, {
          workspaceId: otherWorkspaceId,
          name: "Foreign",
        });
        const error = yield* repository
          .insert({ scope, project: foreign })
          .pipe(Effect.flip);

        assert.instanceOf(error, RepositoryError.Unexpected);
      })
    );

    it.effect("applies sparse patches without replacing absent fields", () =>
      Effect.gen(function* () {
        const existing = makeProjectFixture(fixtures, { name: "Existing" });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const updated = updateProject(existing, { isBillable: true });
        const persisted = yield* repository.update({
          scope,
          project: updated,
        });

        assert.strictEqual(persisted.name, "Existing");
        assert.isTrue(persisted.isBillable);
        assert.strictEqual(
          Option.getOrThrow(yield* repository.findById({ scope, projectId })),
          persisted
        );
      })
    );

    it.effect("fails scoped updates without changing a foreign Project", () =>
      Effect.gen(function* () {
        const foreign = makeProjectFixture(fixtures, {
          workspaceId: otherWorkspaceId,
          name: "Foreign",
        });
        const harness = yield* makeHarness([foreign]);
        const repository = ProjectRepository.of(harness.repository);
        const error = yield* repository
          .update({
            scope,
            project: updateProject(foreign, { isBillable: true }),
          })
          .pipe(Effect.flip);

        assert.instanceOf(error, ProjectNotFoundError);
        assert.strictEqual(
          Option.getOrThrow(
            yield* repository.findById({
              scope: otherScope,
              projectId: foreign.id,
            })
          ),
          foreign
        );
      })
    );
  });
};

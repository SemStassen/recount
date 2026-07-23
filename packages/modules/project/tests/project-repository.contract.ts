import { assert, describe, it } from "@effect/vitest";
import { RepositoryError } from "@recount/core";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
} from "@recount/project";
import { Effect } from "effect";

import {
  makeProjectFixture,
  makeProjectFixtures,
} from "./project-test-support";

const fixtures = makeProjectFixtures();
const { otherWorkspaceId, projectId, scope } = fixtures;
const otherScope = { workspaceId: otherWorkspaceId } as const;

export interface ProjectRepositoryHarness {
  readonly repository: ProjectRepository["Service"];
}

export type MakeProjectRepositoryHarness = (
  initial: ReadonlyArray<Project.Type>
) => Effect.Effect<ProjectRepositoryHarness>;

export const projectRepositoryContract = (
  label: string,
  makeHarness: MakeProjectRepositoryHarness
) => {
  describe(`ProjectRepository contract: ${label}`, () => {
    it.effect("requires scoped retrieval", () =>
      Effect.gen(function* () {
        const existing = makeProjectFixture(fixtures, { name: "Existing" });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const found = yield* repository.get({ scope, projectId });
        const missing = yield* repository
          .get({ scope: otherScope, projectId })
          .pipe(Effect.flip);

        assert.strictEqual(found, existing);
        assert.instanceOf(missing, ProjectNotFoundError);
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

        assert.instanceOf(error, RepositoryError);
      })
    );

    it.effect("applies sparse patches without replacing absent fields", () =>
      Effect.gen(function* () {
        const existing = makeProjectFixture(fixtures, { name: "Existing" });
        const harness = yield* makeHarness([existing]);
        const repository = ProjectRepository.of(harness.repository);
        const updated = Project.update(existing, { isBillable: true });
        const persisted = yield* repository.update({
          scope,
          project: updated,
        });

        assert.strictEqual(persisted.name, "Existing");
        assert.isTrue(persisted.isBillable);
        assert.strictEqual(
          yield* repository.get({ scope, projectId }),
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
            project: Project.update(foreign, { isBillable: true }),
          })
          .pipe(Effect.flip);

        assert.instanceOf(error, ProjectNotFoundError);
        assert.strictEqual(
          yield* repository.get({
            scope: otherScope,
            projectId: foreign.id,
          }),
          foreign
        );
      })
    );
  });
};

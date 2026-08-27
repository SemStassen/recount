import { assert, describe, it } from "@effect/vitest";
import { ProjectId, RepositoryError } from "@recount/kernel";
import {
  CreateProjectCommand,
  ProjectAlreadyExistsError,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  UpdateProjectCommand,
} from "@recount/project";
import type { Project } from "@recount/project";
import {
  projectCommandsContract,
  projectRepositoryContract,
} from "@recount/project/testing";
import { Effect, Option, Ref, Result, Schema } from "effect";

import {
  makeProjectFixture,
  makeProjectFixtures,
  makeProjectTestLayer,
} from "./project-test-support.ts";

const fixtures = makeProjectFixtures();
const { otherWorkspaceId, projectId, otherProjectId, scope } = fixtures;
const makeProject = (input: Parameters<typeof makeProjectFixture>[1] = {}) =>
  makeProjectFixture(fixtures, input);

const makeRepositoryFixture = (initial: ReadonlyArray<Project> = []) =>
  Effect.gen(function* () {
    const projects = yield* Ref.make(initial);
    const writes = yield* Ref.make(0);

    const find = (
      requestedWorkspaceId: Project["workspaceId"],
      id: Project["id"]
    ) =>
      Ref.get(projects).pipe(
        Effect.map((all) =>
          all.find(
            (project) =>
              project.workspaceId === requestedWorkspaceId && project.id === id
          )
        )
      );

    const findById: ProjectRepository["Service"]["findById"] = ({
      scope: requestedScope,
      projectId: id,
    }) =>
      find(requestedScope.workspaceId, id).pipe(
        Effect.map(Option.fromNullishOr)
      );

    const adapter = {
      findById,
      insert: ({ scope: requestedScope, project }) =>
        Effect.gen(function* () {
          if (project.workspaceId !== requestedScope.workspaceId) {
            return yield* Effect.fail(
              new RepositoryError.Unexpected({
                cause: "Project does not belong to the current Workspace",
              })
            );
          }
          const all = yield* Ref.get(projects);
          if (all.some((candidate) => candidate.id === project.id)) {
            return yield* Effect.fail(
              new ProjectAlreadyExistsError({
                projectId: project.id,
              })
            );
          }
          yield* Ref.set(projects, [...all, project]);
          yield* Ref.update(writes, (count) => count + 1);
          return project;
        }),
      update: ({ scope: requestedScope, project }) =>
        Effect.gen(function* () {
          const maybeProject = yield* findById({
            scope: requestedScope,
            projectId: project.id,
          });
          if (Option.isNone(maybeProject)) {
            return yield* Effect.fail(
              new ProjectNotFoundError({ projectId: project.id })
            );
          }
          yield* Ref.update(projects, (all) =>
            all.map((current) =>
              current.workspaceId === requestedScope.workspaceId &&
              current.id === project.id
                ? project
                : current
            )
          );
          yield* Ref.update(writes, (count) => count + 1);
          return project;
        }),
    } satisfies ProjectRepository["Service"];

    const repository = ProjectRepository.of(adapter);
    const commands = yield* ProjectCommands.pipe(
      Effect.provide(makeProjectTestLayer(repository))
    );

    return {
      adapter,
      commands,
      repository,
      writes: Ref.get(writes),
    };
  });

describe(ProjectCommands, () => {
  describe("command schemas", () => {
    it.effect("normalizes inputs and generates omitted create IDs", () =>
      Effect.gen(function* () {
        const create = yield* Schema.decodeUnknownEffect(CreateProjectCommand)({
          id: projectId,
          name: "  Internal  ",
          isBillable: false,
        });
        const update = yield* Schema.decodeUnknownEffect(UpdateProjectCommand)({
          projectId,
          patch: { name: "  Client work  " },
        });
        const generated = yield* CreateProjectCommand.makeEffect({
          name: "Generated",
        });

        assert.strictEqual(create.name, "Internal");
        assert.strictEqual(update.patch.name, "Client work");
        assert.isTrue(Schema.is(ProjectId)(generated.id));
        assert.isFalse(generated.isBillable);
      })
    );

    it.effect("rejects invalid schema-level names before execution", () =>
      Effect.gen(function* () {
        const create = yield* Schema.decodeUnknownEffect(CreateProjectCommand)({
          id: projectId,
          name: "   ",
          isBillable: false,
        }).pipe(Effect.result);
        const update = yield* Schema.decodeUnknownEffect(UpdateProjectCommand)({
          projectId,
          patch: { name: "   " },
        }).pipe(Effect.result);

        assert.isTrue(Result.isFailure(create));
        assert.isTrue(Result.isFailure(update));
        if (Result.isFailure(create)) {
          assert.isTrue(Schema.isSchemaError(create.failure));
        }
        if (Result.isFailure(update)) {
          assert.isTrue(Schema.isSchemaError(update.failure));
        }
      })
    );

    it.effect("decodes untrusted commands through the operation schema", () =>
      Effect.gen(function* () {
        const command = yield* Schema.decodeUnknownEffect(UpdateProjectCommand)(
          {
            projectId,
            patch: { name: "  Decoded  " },
          }
        );

        assert.strictEqual(command.patch.name, "Decoded");
      })
    );

    it.effect("requires generated IDs when decoding create commands", () =>
      Effect.gen(function* () {
        const error = yield* Schema.decodeUnknownEffect(CreateProjectCommand)({
          name: "Internal",
          isBillable: false,
        }).pipe(Effect.flip);

        assert.isTrue(Schema.isSchemaError(error));
      })
    );
  });

  describe("create", () => {
    it.effect("preserves duplicate identity errors from the repository", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([
          makeProject({ workspaceId: otherWorkspaceId }),
        ]);
        const command = yield* CreateProjectCommand.makeEffect({
          id: projectId,
          name: "Duplicate",
        });
        const error = yield* fixture.commands
          .create({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, ProjectAlreadyExistsError);
      })
    );
  });

  describe("update", () => {
    it.effect("preserves fields absent from a sparse update", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([makeProject({})]);
        const command = yield* UpdateProjectCommand.makeEffect({
          projectId,
          patch: { name: "Client work" },
        });
        const project = yield* fixture.commands.update({
          scope,
          command,
        });

        assert.strictEqual(project.name, "Client work");
        assert.isFalse(project.isBillable);
      })
    );

    it.effect("accepts an empty patch without writing", () =>
      Effect.gen(function* () {
        const current = makeProject({});
        const fixture = yield* makeRepositoryFixture([current]);
        const command = yield* UpdateProjectCommand.makeEffect({
          projectId,
          patch: {},
        });
        const project = yield* fixture.commands.update({
          scope,
          command,
        });

        assert.strictEqual(project, current);
        assert.strictEqual(yield* fixture.writes, 0);
      })
    );

    it.effect("preserves same-value caller intent as a sparse write", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([makeProject({})]);
        const command = yield* UpdateProjectCommand.makeEffect({
          projectId,
          patch: { name: "Internal" },
        });
        yield* fixture.commands.update({ scope, command });

        assert.strictEqual(yield* fixture.writes, 1);
      })
    );

    it.effect("fails required retrieval outside the scoped identity", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([makeProject({})]);
        const command = yield* UpdateProjectCommand.makeEffect({
          projectId: otherProjectId,
          patch: { name: "Missing" },
        });
        const error = yield* fixture.commands
          .update({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, ProjectNotFoundError);
      })
    );

    it.effect("preserves an update race reported by the repository", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([makeProject({})]);
        const command = yield* UpdateProjectCommand.makeEffect({
          projectId,
          patch: { name: "Raced" },
        });
        const repository = ProjectRepository.of({
          ...fixture.adapter,
          update: () => Effect.fail(new ProjectNotFoundError({ projectId })),
        });
        const commands = yield* ProjectCommands.pipe(
          Effect.provide(makeProjectTestLayer(repository))
        );
        const error = yield* commands
          .update({ scope, command })
          .pipe(Effect.flip);

        assert.instanceOf(error, ProjectNotFoundError);
      })
    );
  });
});

const makeContractHarness = (initial: ReadonlyArray<Project>) =>
  makeRepositoryFixture(initial).pipe(
    Effect.map((fixture) => ({
      repository: fixture.repository,
    }))
  );

projectRepositoryContract("in-memory reference adapter", makeContractHarness);
projectCommandsContract("in-memory reference adapter", makeContractHarness);

import { assert, describe, it } from "@effect/vitest";
import { ProjectId, RepositoryError, WorkspaceId } from "@recount/core";
import type { ProjectUpdate } from "@recount/project";
import {
  CreateProject,
  Project,
  ProjectAlreadyExistsError,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  UpdateProject,
} from "@recount/project";
import {
  projectCommandsContract,
  projectRepositoryContract,
} from "@recount/project/testing";
import { Effect, Option, Ref, Result, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000003");
const otherProjectId = decode(ProjectId)(
  "01890f47-7c00-7000-8000-000000000004"
);
const scope = { workspaceId } as const;
const makeProject = (input: {
  readonly id?: Project["id"];
  readonly workspaceId?: Project["workspaceId"];
  readonly name?: string;
  readonly isBillable?: boolean;
}) =>
  decode(Project)({
    id: input.id ?? projectId,
    workspaceId: input.workspaceId ?? workspaceId,
    name: input.name ?? "Internal",
    isBillable: input.isBillable ?? false,
  });

const makeRepositoryFixture = (initial: ReadonlyArray<Project> = []) =>
  Effect.gen(function* () {
    const projects = yield* Ref.make(initial);
    const writes = yield* Ref.make(0);
    const lastPatch = yield* Ref.make(Option.none<typeof ProjectUpdate.Type>());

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

    const get: ProjectRepository["Service"]["get"] = ({
      scope: requestedScope,
      projectId: id,
    }) =>
      Effect.gen(function* () {
        const project = yield* find(requestedScope.workspaceId, id);
        if (project === undefined) {
          return yield* Effect.fail(
            new ProjectNotFoundError({ projectId: id })
          );
        }
        return project;
      });

    const adapter = {
      get,
      insert: ({ scope: requestedScope, project }) =>
        Effect.gen(function* () {
          if (project.workspaceId !== requestedScope.workspaceId) {
            return yield* Effect.fail(
              new RepositoryError({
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
      update: ({ scope: requestedScope, projectId: id, patch }) =>
        Effect.gen(function* () {
          const current = yield* get({
            scope: requestedScope,
            projectId: id,
          });
          const updated = Project.update(current, patch);
          yield* Ref.update(projects, (all) =>
            all.map((project) =>
              project.workspaceId === requestedScope.workspaceId &&
              project.id === id
                ? updated
                : project
            )
          );
          yield* Ref.set(lastPatch, Option.some(patch));
          yield* Ref.update(writes, (count) => count + 1);
          return updated;
        }),
    } satisfies ProjectRepository["Service"];

    const repository = ProjectRepository.of(adapter);
    const commands = yield* ProjectCommands.make.pipe(
      Effect.provideService(ProjectRepository, repository)
    );

    return {
      adapter,
      commands,
      repository,
      projects: Ref.get(projects),
      writes: Ref.get(writes),
      lastPatch: Ref.get(lastPatch),
    };
  });

describe("ProjectCommands", () => {
  describe("command schemas", () => {
    it.effect("normalizes inputs and generates omitted create IDs", () =>
      Effect.gen(function* () {
        const createInput = yield* Schema.decodeUnknownEffect(
          CreateProject.Input
        )({
          id: projectId,
          name: "  Internal  ",
        });
        const create = yield* CreateProject.Command.makeEffect(createInput);
        const update = yield* Schema.decodeUnknownEffect(UpdateProject.Command)(
          {
            projectId,
            patch: { name: "  Client work  " },
          }
        );
        const generated = yield* CreateProject.Command.makeEffect({
          name: "Generated",
        });

        assert.strictEqual(create.name, "Internal");
        assert.strictEqual(update.patch.name, "Client work");
        assert.isTrue(Schema.is(ProjectId)(generated.id));
      })
    );

    it.effect("rejects invalid schema-level names before execution", () =>
      Effect.gen(function* () {
        const create = yield* Schema.decodeUnknownEffect(CreateProject.Input)({
          id: projectId,
          name: "   ",
        }).pipe(Effect.result);
        const update = yield* Schema.decodeUnknownEffect(UpdateProject.Command)(
          { projectId, patch: { name: "   " } }
        ).pipe(Effect.result);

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
        const command = yield* Schema.decodeUnknownEffect(
          UpdateProject.Command
        )({
          projectId,
          patch: { name: "  Decoded  " },
        });

        assert.strictEqual(command.patch.name, "Decoded");
      })
    );

    it.effect("requires generated IDs when decoding create commands", () =>
      Effect.gen(function* () {
        const result = yield* Schema.decodeUnknownEffect(CreateProject.Command)(
          {
            name: "Internal",
          }
        ).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
      })
    );
  });

  describe("create", () => {
    it.effect("preserves duplicate identity errors from the repository", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([
          makeProject({ workspaceId: otherWorkspaceId }),
        ]);
        const command = yield* CreateProject.Command.makeEffect({
          id: projectId,
          name: "Duplicate",
        });
        const result = yield* fixture.commands
          .create({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectAlreadyExistsError);
        }
      })
    );
  });

  describe("update", () => {
    it.effect("persists only normalized caller-present fields", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([makeProject({})]);
        const command = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Client work" },
        });
        const project = yield* fixture.commands.update({
          scope,
          command,
        });

        assert.strictEqual(project.name, "Client work");
        assert.isFalse(project.isBillable);
        const patch = yield* fixture.lastPatch;
        assert.isTrue(Option.isSome(patch));
        if (Option.isSome(patch)) {
          assert.deepStrictEqual(patch.value, { name: "Client work" });
        }
      })
    );

    it.effect("accepts an empty patch without writing", () =>
      Effect.gen(function* () {
        const current = makeProject({});
        const fixture = yield* makeRepositoryFixture([current]);
        const command = yield* UpdateProject.Command.makeEffect({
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
        const command = yield* UpdateProject.Command.makeEffect({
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
        const command = yield* UpdateProject.Command.makeEffect({
          projectId: otherProjectId,
          patch: { name: "Missing" },
        });
        const result = yield* fixture.commands
          .update({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
      })
    );

    it.effect("preserves an update race reported by the repository", () =>
      Effect.gen(function* () {
        const fixture = yield* makeRepositoryFixture([makeProject({})]);
        const command = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Raced" },
        });
        const repository = ProjectRepository.of({
          ...fixture.adapter,
          update: () => Effect.fail(new ProjectNotFoundError({ projectId })),
        });
        const commands = yield* ProjectCommands.make.pipe(
          Effect.provideService(ProjectRepository, repository)
        );
        const result = yield* commands
          .update({ scope, command })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
      })
    );
  });
});

const makeContractHarness = (initial: ReadonlyArray<Project>) =>
  makeRepositoryFixture(initial).pipe(
    Effect.map((fixture) => ({
      repository: fixture.repository,
      projects: fixture.projects,
    }))
  );

projectRepositoryContract("shared reference adapter", makeContractHarness);
projectCommandsContract("shared reference adapter", makeContractHarness);

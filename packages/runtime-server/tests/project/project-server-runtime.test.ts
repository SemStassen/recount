import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import { Database } from "@recount/db";
import {
  ArchiveProject,
  CreateProject,
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
  RestoreProject,
  UpdateProject,
} from "@recount/project";
import { Effect, Layer, Ref, Result, Schema } from "effect";

import { ProjectQueries } from "../../src/project/project-queries";
import * as ProjectServer from "../../src/project/project-server-runtime";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000003");

const makeProject = (input: {
  readonly workspaceId?: Project["workspaceId"];
  readonly projectId?: Project["id"];
  readonly name?: string;
  readonly archivedAt?: Project["archivedAt"];
}) =>
  Project.make({
    id: input.projectId ?? projectId,
    workspaceId: input.workspaceId ?? workspaceId,
    name: input.name ?? "Internal",
    isBillable: false,
    archivedAt: input.archivedAt ?? null,
  });

const makeRuntimeFixture = (initial: ReadonlyArray<Project> = []) =>
  Effect.gen(function* () {
    const projects = yield* Ref.make(initial);
    const transactions = yield* Ref.make(0);
    const updates = yield* Ref.make(0);

    const get: ProjectRepository["Service"]["get"] = ({
      scope,
      projectId: requestedId,
    }) =>
      Effect.gen(function* () {
        const all = yield* Ref.get(projects);
        const project = all.find(
          (candidate) =>
            candidate.workspaceId === scope.workspaceId &&
            candidate.id === requestedId
        );
        if (project === undefined) {
          return yield* Effect.fail(
            new ProjectNotFoundError({ projectId: requestedId })
          );
        }
        return project;
      });

    const repository = ProjectRepository.of({
      get,
      insert: ({ project }) =>
        Effect.gen(function* () {
          const all = yield* Ref.get(projects);
          if (all.some((candidate) => candidate.id === project.id)) {
            return yield* Effect.fail(
              new ProjectAlreadyExistsError({
                projectId: project.id,
              })
            );
          }
          yield* Ref.set(projects, [...all, project]);
          return project;
        }),
      update: ({ scope, projectId: requestedId, patch }) =>
        Effect.gen(function* () {
          const current = yield* get({ scope, projectId: requestedId });
          const updated = Project.applyPatch(current, patch);
          yield* Ref.update(projects, (all) =>
            all.map((project) =>
              project.workspaceId === scope.workspaceId &&
              project.id === requestedId
                ? updated
                : project
            )
          );
          yield* Ref.update(updates, (count) => count + 1);
          return updated;
        }),
    });

    const queries = ProjectQueries.of({
      available: ({ scope }) =>
        Ref.get(projects).pipe(
          Effect.map((all) =>
            all.filter(
              (project) =>
                project.workspaceId === scope.workspaceId &&
                Project.isAvailableForAssignment(project)
            )
          )
        ),
      all: ({ scope }) =>
        Ref.get(projects).pipe(
          Effect.map((all) =>
            all.filter((project) => project.workspaceId === scope.workspaceId)
          )
        ),
    });

    const database = Database.of({
      /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
      drizzle: undefined as never,
      /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
      pgPool: undefined as never,
      withTransaction: (effect) =>
        Ref.update(transactions, (count) => count + 1).pipe(
          Effect.andThen(effect)
        ),
    });

    const runtimeLayer = (
      overrides: {
        readonly authorizer?: ProjectServer.Authorizer["Service"];
        readonly repository?: ProjectRepository["Service"];
      } = {}
    ) => {
      const authorizerLayer = Layer.succeed(
        ProjectServer.Authorizer,
        overrides.authorizer ??
          ProjectServer.Authorizer.of({
            authorize: () => Effect.succeed({ workspaceId }),
          })
      );
      const dependencies = Layer.mergeAll(
        authorizerLayer,
        Layer.succeed(ProjectRepository, overrides.repository ?? repository),
        Layer.succeed(ProjectQueries, queries),
        Layer.succeed(Database, database)
      );

      return ProjectServer.Runtime.layer.pipe(Layer.provide(dependencies));
    };

    return {
      layer: runtimeLayer(),
      repository,
      runtimeLayer,
      projects: Ref.get(projects),
      transactions: Ref.get(transactions),
      updates: Ref.get(updates),
    };
  });

describe("Project server runtime", () => {
  it.effect("runs explicit command methods through the shared Facade", () =>
    Effect.gen(function* () {
      const fixture = yield* makeRuntimeFixture();

      return yield* Effect.gen(function* () {
        const runtime = yield* ProjectServer.Runtime;
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Internal",
        });
        const created = yield* runtime.createProject(create);
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Client work", isBillable: true },
        });
        const updated = yield* runtime.updateProject(update);
        const archive = yield* ArchiveProject.Command.makeEffect({
          projectId,
        });
        const archived = yield* runtime.archiveProject(archive);
        const restore = yield* RestoreProject.Command.makeEffect({
          projectId,
        });
        const restored = yield* runtime.restoreProject(restore);

        assert.strictEqual(created.id, projectId);
        assert.strictEqual(updated.name, "Client work");
        assert.isTrue(updated.isBillable);
        assert.isTrue(Project.isArchived(archived));
        assert.isFalse(Project.isArchived(restored));
        assert.strictEqual((yield* runtime.projects).length, 1);
        assert.strictEqual((yield* runtime.allProjects).length, 1);
        assert.strictEqual(yield* fixture.transactions, 4);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("authorizes decoded operation details", () =>
    Effect.gen(function* () {
      const fixture = yield* makeRuntimeFixture();
      const operations = yield* Ref.make<
        ReadonlyArray<ProjectServer.Operation>
      >([]);
      const authorizer = ProjectServer.Authorizer.of({
        authorize: (operation) =>
          Ref.update(operations, (current) => [...current, operation]).pipe(
            Effect.as({ workspaceId })
          ),
      });
      const layer = fixture.runtimeLayer({ authorizer });

      return yield* Effect.gen(function* () {
        const runtime = yield* ProjectServer.Runtime;
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Authorized",
        });

        yield* runtime.createProject(create);
        yield* runtime.allProjects;

        assert.deepStrictEqual(yield* Ref.get(operations), [
          { _tag: "CreateProject", command: create },
          { _tag: "ListProjects", includeArchived: true },
        ]);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("keeps query and command scope enforcement aligned", () =>
    Effect.gen(function* () {
      const foreign = makeProject({
        workspaceId: otherWorkspaceId,
        name: "Foreign",
      });
      const fixture = yield* makeRuntimeFixture([foreign]);

      return yield* Effect.gen(function* () {
        const runtime = yield* ProjectServer.Runtime;
        const archive = yield* ArchiveProject.Command.makeEffect({
          projectId,
        });
        const result = yield* runtime
          .archiveProject(archive)
          .pipe(Effect.result);

        assert.deepStrictEqual(yield* runtime.projects, []);
        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect(
    "runs accepted empty updates in a transaction without writing",
    () =>
      Effect.gen(function* () {
        const current = makeProject({ name: "Unchanged" });
        const fixture = yield* makeRuntimeFixture([current]);

        return yield* Effect.gen(function* () {
          const runtime = yield* ProjectServer.Runtime;
          const update = yield* UpdateProject.Command.makeEffect({
            projectId,
            patch: {},
          });
          const result = yield* runtime.updateProject(update);

          assert.strictEqual(result, current);
          assert.strictEqual(yield* fixture.transactions, 1);
          assert.strictEqual(yield* fixture.updates, 0);
        }).pipe(Effect.provide(fixture.layer));
      })
  );

  it.effect("preserves repository race errors", () =>
    Effect.gen(function* () {
      const fixture = yield* makeRuntimeFixture([makeProject({})]);
      const failingRepository = ProjectRepository.of({
        get: () => Effect.succeed(makeProject({})),
        insert: () => Effect.die("insert should not run"),
        update: () => Effect.fail(new ProjectNotFoundError({ projectId })),
      });
      const layer = fixture.runtimeLayer({ repository: failingRepository });

      return yield* Effect.gen(function* () {
        const runtime = yield* ProjectServer.Runtime;
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Raced" },
        });
        const result = yield* runtime.updateProject(update).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("does not enter a transaction when authorization fails", () =>
    Effect.gen(function* () {
      const fixture = yield* makeRuntimeFixture();
      const denied = ProjectServer.Authorizer.of({
        authorize: () =>
          Effect.fail(new ProjectServer.AuthorizationDeniedError()),
      });
      const layer = fixture.runtimeLayer({ authorizer: denied });

      return yield* Effect.gen(function* () {
        const runtime = yield* ProjectServer.Runtime;
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Denied",
        });
        const result = yield* runtime.createProject(create).pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        assert.strictEqual(yield* fixture.transactions, 0);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("rejects malformed commands before authorization", () =>
    Effect.gen(function* () {
      const fixture = yield* makeRuntimeFixture();
      const denied = ProjectServer.Authorizer.of({
        authorize: () =>
          Effect.fail(new ProjectServer.AuthorizationDeniedError()),
      });
      const layer = fixture.runtimeLayer({ authorizer: denied });

      return yield* Effect.gen(function* () {
        const runtime = yield* ProjectServer.Runtime;
        const result = yield* runtime
          .createProject({
            name: "Missing identity",
          })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.isTrue(Schema.isSchemaError(result.failure));
        }
        assert.strictEqual(yield* fixture.transactions, 0);
      }).pipe(Effect.provide(layer));
    })
  );
});

import { assert, describe, it } from "@effect/vitest";
/* oxlint-disable typescript/no-unsafe-type-assertion */
import {
  Authorization,
  AuthorizationDeniedError,
} from "@recount/authorization";
import { Database } from "@recount/db";
import {
  ProjectId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import {
  CreateProject,
  Project,
  ProjectAlreadyExistsError,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  UpdateProject,
} from "@recount/project";
import { WorkspaceContext } from "@recount/protocol";
import type { WorkspaceContextShape } from "@recount/protocol";
import { Effect, Layer, Option, Ref, Result, Schema } from "effect";

import { ProjectsOperations } from "../../src/index.ts";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000003");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000004"
);
const ownerRole = WorkspaceRole.make("owner");
const memberRole = WorkspaceRole.make("member");
const adminRole = WorkspaceRole.make("admin");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000006");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000007"
);

const makeWorkspaceContext = (
  role = ownerRole,
  selectedWorkspaceId = workspaceId
) =>
  WorkspaceContext.of({
    workspace: { id: selectedWorkspaceId },
    workspaceMember: { id: workspaceMemberId, role },
  });

const makeProject = (input: {
  readonly workspaceId?: Project["workspaceId"];
  readonly projectId?: Project["id"];
  readonly name?: string;
}) =>
  decode(Project)({
    id: input.projectId ?? projectId,
    workspaceId: input.workspaceId ?? workspaceId,
    name: input.name ?? "Internal",
    isBillable: false,
  });

const makeFlowFixture = (initial: ReadonlyArray<Project> = []) =>
  Effect.gen(function* () {
    const projects = yield* Ref.make(initial);
    const transactions = yield* Ref.make(0);
    const updates = yield* Ref.make(0);

    const findById: ProjectRepository["Service"]["findById"] = ({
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
        return Option.fromNullishOr(project);
      });

    const repository = ProjectRepository.of({
      findById,
      insert: ({ project }) =>
        Effect.gen(function* () {
          const all = yield* Ref.get(projects);
          if (all.some((candidate) => candidate.id === project.id)) {
            return yield* Effect.fail(
              new ProjectAlreadyExistsError({ projectId: project.id })
            );
          }
          yield* Ref.set(projects, [...all, project]);
          return project;
        }),
      update: ({ scope, project }) =>
        Effect.gen(function* () {
          const maybeProject = yield* findById({
            scope,
            projectId: project.id,
          });
          if (Option.isNone(maybeProject)) {
            return yield* Effect.fail(
              new ProjectNotFoundError({ projectId: project.id })
            );
          }
          yield* Ref.update(projects, (all) =>
            all.map((current) =>
              current.workspaceId === scope.workspaceId &&
              current.id === project.id
                ? project
                : current
            )
          );
          yield* Ref.update(updates, (count) => count + 1);
          return project;
        }),
    });

    const database = Database.of({
      drizzle: undefined as never,
      pgPool: undefined as never,
      withTransaction: (effect) =>
        Ref.update(transactions, (count) => count + 1).pipe(
          Effect.andThen(effect)
        ),
    });

    const flowsLayer = (repositoryOverride = repository) => {
      const repositoryLayer = Layer.succeed(
        ProjectRepository,
        repositoryOverride
      );
      const commandsLayer = ProjectCommands.layer.pipe(
        Layer.provide(repositoryLayer)
      );
      const dependencies = Layer.mergeAll(
        commandsLayer,
        repositoryLayer,
        Layer.succeed(Database, database)
      );
      return Layer.effect(ProjectsOperations, ProjectsOperations.make).pipe(
        Layer.provide(Authorization.layer),
        Layer.provide(dependencies)
      );
    };

    const flowLayer = (
      overrides: {
        readonly repository?: ProjectRepository["Service"];
        readonly workspaceContext?: WorkspaceContextShape;
      } = {}
    ) =>
      Layer.merge(
        flowsLayer(overrides.repository),
        Layer.succeed(
          WorkspaceContext,
          overrides.workspaceContext ?? makeWorkspaceContext()
        )
      );

    return {
      layer: flowLayer(),
      flowLayer,
      flowsLayer: flowsLayer(),
      projects: Ref.get(projects),
      transactions: Ref.get(transactions),
      updates: Ref.get(updates),
    };
  });

describe(ProjectsOperations, () => {
  it.effect("runs explicit command methods through the shared Facade", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();

      return yield* Effect.gen(function* () {
        const operations = yield* ProjectsOperations;
        const create = yield* CreateProject.Command.makeEffect({
          id: projectId,
          name: "Internal",
        });
        const created = yield* operations.createProject(create);
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Client work", isBillable: true },
        });
        const updated = yield* operations.updateProject(update);

        assert.strictEqual(created.id, projectId);
        assert.strictEqual(created.workspaceId, workspaceId);
        assert.strictEqual(updated.name, "Client work");
        assert.isTrue(updated.isBillable);
        assert.strictEqual(yield* fixture.transactions, 2);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("enforces the ambient Workspace snapshot", () =>
    Effect.gen(function* () {
      const foreign = makeProject({ workspaceId: otherWorkspaceId });
      const fixture = yield* makeFlowFixture([foreign]);

      return yield* Effect.gen(function* () {
        const operations = yield* ProjectsOperations;
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Out of scope" },
        });
        const result = yield* operations
          .updateProject(update)
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
        assert.strictEqual(yield* fixture.transactions, 1);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect(
    "runs accepted empty updates in a transaction without writing",
    () =>
      Effect.gen(function* () {
        const current = makeProject({ name: "Unchanged" });
        const fixture = yield* makeFlowFixture([current]);

        return yield* Effect.gen(function* () {
          const operations = yield* ProjectsOperations;
          const update = yield* UpdateProject.Command.makeEffect({
            projectId,
            patch: {},
          });

          assert.strictEqual(yield* operations.updateProject(update), current);
          assert.strictEqual(yield* fixture.transactions, 1);
          assert.strictEqual(yield* fixture.updates, 0);
        }).pipe(Effect.provide(fixture.layer));
      })
  );

  it.effect("preserves repository race errors", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture([makeProject({})]);
      const failingRepository = ProjectRepository.of({
        findById: () => Effect.succeed(Option.some(makeProject({}))),
        insert: () => Effect.die("insert should not run"),
        update: () => Effect.fail(new ProjectNotFoundError({ projectId })),
      });

      return yield* Effect.gen(function* () {
        const operations = yield* ProjectsOperations;
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Raced" },
        });
        const result = yield* operations
          .updateProject(update)
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
      }).pipe(
        Effect.provide(fixture.flowLayer({ repository: failingRepository }))
      );
    })
  );

  it.effect("does not enter a transaction when authorization fails", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();

      const create = yield* CreateProject.Command.makeEffect({
        id: projectId,
        name: "Denied",
      });

      return yield* Effect.gen(function* () {
        const operations = yield* ProjectsOperations;
        const result = yield* operations
          .createProject(create)
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, AuthorizationDeniedError);
        }
        assert.strictEqual(yield* fixture.transactions, 0);
      }).pipe(
        Effect.provide(
          fixture.flowLayer({
            workspaceContext: makeWorkspaceContext(memberRole),
          })
        )
      );
    })
  );

  it.effect("uses the ambient Workspace role snapshot", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();
      const create = yield* CreateProject.Command.makeEffect({
        id: projectId,
        name: "Contextual role",
      });
      return yield* Effect.gen(function* () {
        const operations = yield* ProjectsOperations;
        const run = (workspaceContext: WorkspaceContextShape) =>
          operations
            .createProject(create)
            .pipe(Effect.provideService(WorkspaceContext, workspaceContext));

        const denied = yield* run(makeWorkspaceContext(memberRole)).pipe(
          Effect.result
        );
        assert.isTrue(Result.isFailure(denied));
        assert.strictEqual(yield* fixture.transactions, 0);

        const created = yield* run(makeWorkspaceContext(adminRole));
        assert.strictEqual(created.id, projectId);
        assert.strictEqual(yield* fixture.transactions, 1);
      }).pipe(Effect.provide(fixture.flowsLayer));
    })
  );

  it.effect("rejects malformed commands before authorization", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();

      return yield* Effect.gen(function* () {
        const operations = yield* ProjectsOperations;
        const result = yield* operations
          .createProject({
            name: "Missing identity",
          } as typeof CreateProject.Command.Encoded)
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.isTrue(Schema.isSchemaError(result.failure));
        }
        assert.strictEqual(yield* fixture.transactions, 0);
      }).pipe(
        Effect.provide(
          fixture.flowLayer({
            workspaceContext: makeWorkspaceContext(memberRole),
          })
        )
      );
    })
  );
});

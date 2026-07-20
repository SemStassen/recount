import { assert, describe, it } from "@effect/vitest";
/* oxlint-disable typescript/no-unsafe-type-assertion */
import { AuthorizationDeniedError } from "@recount/authorization";
import { ProjectId, WorkspaceId, WorkspaceRole } from "@recount/core";
import { Database } from "@recount/db";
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
import { Effect, Layer, Ref, Result, Schema } from "effect";

import { ProjectManagementFlows } from "../../src/core-flows/project-management";
import { ProjectQueries } from "../../src/project/project-queries";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000003");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000004"
);
const ownerRole = WorkspaceRole.make("Owner");
const memberRole = WorkspaceRole.make("Member");
const adminRole = WorkspaceRole.make("Admin");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000006");

const request = (
  payload: unknown,
  role = ownerRole,
  selectedWorkspaceId = workspaceId
) => ({ workspaceId: selectedWorkspaceId, role, payload });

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

const makeFlowFixture = (initial: ReadonlyArray<Project> = []) =>
  Effect.gen(function* () {
    const projects = yield* Ref.make(initial);
    const transactions = yield* Ref.make(0);
    const updates = yield* Ref.make(0);

    const get: ProjectRepository["Service"]["get"] = ({
      workspaceId: requestedWorkspaceId,
      projectId: requestedId,
    }) =>
      Effect.gen(function* () {
        const all = yield* Ref.get(projects);
        const project = all.find(
          (candidate) =>
            candidate.workspaceId === requestedWorkspaceId &&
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
              new ProjectAlreadyExistsError({ projectId: project.id })
            );
          }
          yield* Ref.set(projects, [...all, project]);
          return project;
        }),
      update: ({
        workspaceId: requestedWorkspaceId,
        projectId: requestedId,
        patch,
      }) =>
        Effect.gen(function* () {
          const current = yield* get({
            workspaceId: requestedWorkspaceId,
            projectId: requestedId,
          });
          const updated = Project.applyPatch(current, patch);
          yield* Ref.update(projects, (all) =>
            all.map((project) =>
              project.workspaceId === requestedWorkspaceId &&
              project.id === requestedId
                ? updated
                : project
            )
          );
          yield* Ref.update(updates, (count) => count + 1);
          return updated;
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

    const flowLayer = (
      overrides: {
        readonly repository?: ProjectRepository["Service"];
      } = {}
    ) => {
      const repositoryLayer = Layer.succeed(
        ProjectRepository,
        overrides.repository ?? repository
      );
      const commandsLayer = ProjectCommands.layer.pipe(
        Layer.provide(repositoryLayer)
      );
      const queries = ProjectQueries.of({
        available: () => Effect.die("available should not run"),
        all: () => Effect.die("all should not run"),
      });
      const dependencies = Layer.mergeAll(
        commandsLayer,
        Layer.succeed(ProjectQueries, queries),
        Layer.succeed(Database, database)
      );

      return ProjectManagementFlows.layer.pipe(Layer.provide(dependencies));
    };

    return {
      layer: flowLayer(),
      flowLayer,
      projects: Ref.get(projects),
      transactions: Ref.get(transactions),
      updates: Ref.get(updates),
    };
  });

describe("ProjectManagementFlows mutations", () => {
  it.effect("runs explicit command methods through the shared Facade", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();

      return yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Internal",
        });
        const created = yield* flows.createProject(request(create));
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Client work", isBillable: true },
        });
        const updated = yield* flows.updateProject(request(update));
        const archive = yield* ArchiveProject.Command.makeEffect({
          projectId,
        });
        const archived = yield* flows.archiveProject(request(archive));
        const restore = yield* RestoreProject.Command.makeEffect({
          projectId,
        });
        const restored = yield* flows.restoreProject(request(restore));

        assert.strictEqual(created.id, projectId);
        assert.strictEqual(updated.name, "Client work");
        assert.isTrue(updated.isBillable);
        assert.isTrue(Project.isArchived(archived));
        assert.isFalse(Project.isArchived(restored));
        assert.strictEqual(yield* fixture.transactions, 4);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect(
    "enforces the explicit Workspace independently of service construction",
    () =>
      Effect.gen(function* () {
        const foreign = makeProject({ workspaceId: otherWorkspaceId });
        const fixture = yield* makeFlowFixture([foreign]);

        return yield* Effect.gen(function* () {
          const flows = yield* ProjectManagementFlows;
          const archive = yield* ArchiveProject.Command.makeEffect({
            projectId,
          });
          const result = yield* flows
            .archiveProject(request(archive))
            .pipe(Effect.result);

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
        const fixture = yield* makeFlowFixture([current]);

        return yield* Effect.gen(function* () {
          const flows = yield* ProjectManagementFlows;
          const update = yield* UpdateProject.Command.makeEffect({
            projectId,
            patch: {},
          });

          assert.strictEqual(
            yield* flows.updateProject(request(update)),
            current
          );
          assert.strictEqual(yield* fixture.transactions, 1);
          assert.strictEqual(yield* fixture.updates, 0);
        }).pipe(Effect.provide(fixture.layer));
      })
  );

  it.effect("preserves repository race errors", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture([makeProject({})]);
      const failingRepository = ProjectRepository.of({
        get: () => Effect.succeed(makeProject({})),
        insert: () => Effect.die("insert should not run"),
        update: () => Effect.fail(new ProjectNotFoundError({ projectId })),
      });

      return yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        const update = yield* UpdateProject.Command.makeEffect({
          projectId,
          patch: { name: "Raced" },
        });
        const result = yield* flows
          .updateProject(request(update))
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

      return yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Denied",
        });
        const result = yield* flows
          .createProject(request(create, memberRole))
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, AuthorizationDeniedError);
        }
        assert.strictEqual(yield* fixture.transactions, 0);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("uses the explicit Workspace role for every execution", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();

      return yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        const create = yield* CreateProject.Command.makeEffect({
          projectId,
          name: "Contextual role",
        });

        const denied = yield* flows
          .createProject(request(create, memberRole))
          .pipe(Effect.result);
        assert.isTrue(Result.isFailure(denied));
        assert.strictEqual(yield* fixture.transactions, 0);

        const created = yield* flows.createProject(request(create, adminRole));
        assert.strictEqual(created.id, projectId);
        assert.strictEqual(yield* fixture.transactions, 1);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect("rejects malformed commands before authorization", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFlowFixture();

      return yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        const result = yield* flows
          .createProject(request({ name: "Missing identity" }, memberRole))
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.isTrue(Schema.isSchemaError(result.failure));
        }
        assert.strictEqual(yield* fixture.transactions, 0);
      }).pipe(Effect.provide(fixture.layer));
    })
  );
});

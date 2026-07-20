import { assert, describe, it } from "@effect/vitest";
/* oxlint-disable typescript/no-unsafe-type-assertion */
import { AuthorizationDeniedError } from "@recount/authorization";
import { ProjectId, WorkspaceId, WorkspaceRole } from "@recount/core";
import { Database } from "@recount/db";
import { Project, ProjectCommands } from "@recount/project";
import { Effect, Layer, Ref, Result, Schema } from "effect";

import { ProjectManagementFlows } from "../../src/core-flows/project-management";
import { ProjectQueries } from "../../src/project/project-queries";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const memberRole = WorkspaceRole.make("Member");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000002");

const project = Project.make({
  id: projectId,
  workspaceId,
  name: "Internal",
  isBillable: false,
  archivedAt: null,
});

const unusedCommands = ProjectCommands.of({
  create: () => Effect.die("create should not run"),
  update: () => Effect.die("update should not run"),
  archive: () => Effect.die("archive should not run"),
  restore: () => Effect.die("restore should not run"),
});
const unusedDatabase = Database.of({
  drizzle: undefined as never,
  pgPool: undefined as never,
  withTransaction: (effect) => effect,
});
const flowLayer = (queries: ProjectQueries["Service"]) =>
  ProjectManagementFlows.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(ProjectQueries, queries),
        Layer.succeed(ProjectCommands, unusedCommands),
        Layer.succeed(Database, unusedDatabase)
      )
    )
  );

describe("ProjectManagementFlows", () => {
  it.effect("authorizes and scopes available Project listing", () =>
    Effect.gen(function* () {
      const requestedWorkspaces = yield* Ref.make<ReadonlyArray<WorkspaceId>>(
        []
      );
      const queries = ProjectQueries.of({
        available: ({ workspaceId: selectedWorkspaceId }) =>
          Ref.update(requestedWorkspaces, (current) => [
            ...current,
            selectedWorkspaceId,
          ]).pipe(Effect.as([project])),
        all: () => Effect.die("all should not run"),
      });
      const result = yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        return yield* flows.listAvailableProjects({
          workspaceId,
          role: memberRole,
        });
      }).pipe(Effect.provide(flowLayer(queries)));

      assert.deepStrictEqual(result, [project]);
      assert.deepStrictEqual(yield* Ref.get(requestedWorkspaces), [
        workspaceId,
      ]);
    })
  );

  it.effect("rejects management listing before persistence", () =>
    Effect.gen(function* () {
      const executions = yield* Ref.make(0);
      const queries = ProjectQueries.of({
        available: () => Effect.die("available should not run"),
        all: () =>
          Ref.update(executions, (count) => count + 1).pipe(Effect.as([])),
      });

      const result = yield* Effect.gen(function* () {
        const flows = yield* ProjectManagementFlows;
        return yield* flows
          .listAllProjects({ workspaceId, role: memberRole })
          .pipe(Effect.result);
      }).pipe(Effect.provide(flowLayer(queries)));

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, AuthorizationDeniedError);
      }
      assert.strictEqual(yield* Ref.get(executions), 0);
    })
  );
});

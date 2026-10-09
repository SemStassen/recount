import { expect, it } from "@effect/vitest";
import { Database, workspacesTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import {
  WorkspaceOperations,
  WorkspacePatch,
} from "@recount/modules/workspace";
import { Effect, Layer, Schema } from "effect";

import { WorkspaceRepositoryLayer } from "../../src/modules/workspace/workspace-repository.ts";
import {
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

for (const role of ["owner", "admin", "member"] as const) {
  it.effect(
    `renaming as ${role} respects authority and Workspace scope`,
    () => {
      const workspace = makeWorkspaceFixture({ name: "Original" });
      const otherWorkspace = makeWorkspaceFixture({ name: "Other" });

      const member = makeWorkspaceMemberFixture({
        workspace,
        user: makeUserFixture(),
        role,
      });

      const harness = makeRuntimeTestHarness({
        database: pgliteDatabaseLayer,
        workspaces: [
          { workspace, members: [member] },
          { workspace: otherWorkspace },
        ],
        services: WorkspaceOperations.layer.pipe(
          Layer.provide(WorkspaceRepositoryLayer)
        ),
      });

      const rename = Effect.gen(function* () {
        const operations = yield* WorkspaceOperations;

        return yield* operations.update(
          WorkspacePatch.make({ name: "Renamed" })
        );
      });

      return Effect.gen(function* () {
        const database = yield* Database;

        if (role === "member") {
          const error = yield* rename.pipe(harness.as(member), Effect.flip);
          expect(error._tag).toBe("authorization/AuthorizationError");
        } else {
          expect(yield* rename.pipe(harness.as(member))).toStrictEqual({
            ...workspace,
            name: "Renamed",
          });

          // An omitted name preserves the existing value.
          expect(
            yield* Effect.gen(function* () {
              const operations = yield* WorkspaceOperations;

              return yield* operations.update(WorkspacePatch.make({}));
            }).pipe(harness.as(member))
          ).toStrictEqual({ ...workspace, name: "Renamed" });
        }

        const stored = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute();

        expect(stored.find((row) => row.id === workspace.id)).toMatchObject({
          ...workspace,
          name: role === "member" ? "Original" : "Renamed",
        });
        expect(
          stored.find((row) => row.id === otherWorkspace.id)
        ).toMatchObject(otherWorkspace);
      }).pipe(Effect.provide(harness.layer));
    }
  );
}

it.effect("rejects empty and untrimmed Workspace names", () =>
  Effect.gen(function* () {
    for (const name of ["", "   ", " Untrimmed "]) {
      const error = yield* Schema.decodeEffect(WorkspacePatch)({ name }).pipe(
        Effect.flip
      );

      expect(error._tag).toBe("SchemaError");
    }
  })
);

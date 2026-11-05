import { describe, expect, it } from "@effect/vitest";
import { Database, workspacesTable } from "@recount/db";
import { asDatabaseOwner } from "@recount/db/tests/harness/database-owner";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import { Effect } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("renaming a Workspace", () => {
  it.effect.each(["owner", "admin", "member"] as const)(
    "as %s preserves Workspace scope",
    (role) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();
        const otherWorkspace = yield* seedWorkspace();

        const actingMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role,
        });

        for (const patch of [{ name: "Renamed" }, {}]) {
          yield* dispatchAs(actingMember)(
            UpdateWorkspaceCommand.make({ input: { patch } })
          );
        }

        const stored = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute()
          .pipe(asDatabaseOwner);

        expect(stored.find((row) => row.id === workspace.id)).toMatchObject({
          ...workspace,
          name: "Renamed",
        });
        expect(
          stored.find((row) => row.id === otherWorkspace.id)
        ).toMatchObject(otherWorkspace);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

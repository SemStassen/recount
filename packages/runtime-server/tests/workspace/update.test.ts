import { describe, expect, it } from "@effect/vitest";
import { Database, workspacesTable } from "@recount/db";
import {
  UpdateWorkspaceCommand,
  WorkspaceName,
} from "@recount/domain/workspace";
import { Effect, Schema } from "effect";

import { WorkspaceRow } from "#capabilities/workspace/adapters";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("renaming a Workspace", () => {
  it.effect.each(["owner", "admin"] as const)(
    "as %s preserves Workspace scope",
    (role) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();
        const otherWorkspace = yield* seedWorkspace();

        const selfWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role,
        });

        for (const patch of [{ name: WorkspaceName.make("Renamed") }, {}]) {
          yield* dispatchAs(selfWorkspaceMember)(
            UpdateWorkspaceCommand.make({ input: { patch } })
          );
        }

        const stored = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute();

        const workspaceRow =
          yield* Schema.encodeEffect(WorkspaceRow)(workspace);

        const otherWorkspaceRow =
          yield* Schema.encodeEffect(WorkspaceRow)(otherWorkspace);

        expect(stored.find((row) => row.id === workspace.id)).toMatchObject({
          ...workspaceRow,
          name: "Renamed",
        });
        expect(
          stored.find((row) => row.id === otherWorkspace.id)
        ).toMatchObject(otherWorkspaceRow);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("as member is refused", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const error = yield* dispatchAs(member)(
        UpdateWorkspaceCommand.make({
          input: { patch: { name: WorkspaceName.make("Renamed") } },
        })
      ).pipe(Effect.flip);

      const stored = yield* database.drizzle
        .select()
        .from(workspacesTable)
        .execute();

      expect(error._tag).toBe("authorization/AuthorizationError");
      expect(stored).toMatchObject([
        yield* Schema.encodeEffect(WorkspaceRow)(workspace),
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

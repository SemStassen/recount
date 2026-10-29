import { describe, expect, it } from "@effect/vitest";
import { Database, workspacesTable } from "@recount/db";
import {
  WorkspaceOperations,
  WorkspacePatch,
  UpdateWorkspaceCommand,
} from "@recount/domain/workspace";
import { Effect } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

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

        const renamed = { ...workspace, name: "Renamed" };

        const update = (patch: WorkspacePatch) =>
          WorkspaceOperations.pipe(
            Effect.flatMap((workspaceOperations) =>
              workspaceOperations.update(
                UpdateWorkspaceCommand.make({ input: { patch } })
              )
            ),
            asMember(actingMember)
          );

        expect(
          yield* update(WorkspacePatch.make({ name: "Renamed" }))
        ).toStrictEqual(renamed);

        expect(yield* update(WorkspacePatch.make({}))).toStrictEqual(renamed);

        const stored = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute();

        expect(stored.find((row) => row.id === workspace.id)).toMatchObject(
          renamed
        );
        expect(
          stored.find((row) => row.id === otherWorkspace.id)
        ).toMatchObject(otherWorkspace);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

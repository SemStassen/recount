import { describe, expect, it } from "@effect/vitest";
import { Database, workspacesTable } from "@recount/db";
import { WorkspaceOperations, WorkspacePatch } from "@recount/domain/workspace";
import { Effect } from "effect";

import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";
import { seedUserWithWorkspaceMembership } from "../seed/workspace-member.ts";
import { seedWorkspace } from "../seed/workspace.ts";

describe("renaming a Workspace", () => {
  it.effect.each(["owner", "admin", "member"] as const)(
    "as %s preserves Workspace scope",
    (role) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace({ name: "Original" });
        const otherWorkspace = yield* seedWorkspace({ name: "Other" });

        const actingMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role,
        });

        const renamed = { ...workspace, name: "Renamed" };

        const update = (patch: WorkspacePatch) =>
          WorkspaceOperations.pipe(
            Effect.flatMap((workspaceOperations) =>
              workspaceOperations.update(patch)
            ),
            asMember(actingMember)
          );

        expect(
          yield* update(WorkspacePatch.make({ name: "Renamed" }))
        ).toStrictEqual(renamed);

        // An omitted name preserves the existing value.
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
        ).toMatchObject({ name: "Other", slug: otherWorkspace.slug });
      }).pipe(Effect.provide(RuntimeTestLayer))
  );
});

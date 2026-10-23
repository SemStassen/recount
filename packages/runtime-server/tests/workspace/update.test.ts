import { describe, expect, it } from "@effect/vitest";
import { Database, workspacesTable } from "@recount/db";
import { WorkspaceOperations, WorkspacePatch } from "@recount/domain/workspace";
import { Effect } from "effect";

import { makeUserFixture, givenUser } from "../fixtures/user.ts";
import {
  makeWorkspaceMemberFixture,
  givenWorkspaceMember,
} from "../fixtures/workspace-member.ts";
import { makeWorkspaceFixture, givenWorkspace } from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

describe("renaming a Workspace", () => {
  it.effect.each(["owner", "admin", "member"] as const)(
    "as %s preserves Workspace scope",
    (role) => {
      const workspace = makeWorkspaceFixture({ name: "Original" });
      const otherWorkspace = makeWorkspaceFixture({ name: "Other" });

      const user = makeUserFixture();
      const member = makeWorkspaceMemberFixture({ user, role });

      const harness = makeRuntimeTestHarness({
        given: [
          givenWorkspace(workspace),
          givenWorkspace(otherWorkspace),
          givenUser(user),
          givenWorkspaceMember({ workspace, member }),
        ],
      });

      const renamed = { ...workspace, name: "Renamed" };

      const rename = Effect.gen(function* () {
        const workspaceOperations = yield* WorkspaceOperations;

        return yield* workspaceOperations.update(
          WorkspacePatch.make({ name: "Renamed" })
        );
      });

      return Effect.gen(function* () {
        const database = yield* Database;

        expect(yield* rename.pipe(harness.asMember(member))).toStrictEqual(
          renamed
        );

        // An omitted name preserves the existing value.
        expect(
          yield* Effect.gen(function* () {
            const workspaceOperations = yield* WorkspaceOperations;

            return yield* workspaceOperations.update(WorkspacePatch.make({}));
          }).pipe(harness.asMember(member))
        ).toStrictEqual(renamed);

        const stored = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute();

        expect(stored.find((row) => row.id === workspace.id)).toMatchObject(
          renamed
        );
        expect(
          stored.find((row) => row.id === otherWorkspace.id)
        ).toMatchObject({
          name: "Other",
          slug: otherWorkspace.slug,
        });
      }).pipe(Effect.provide(harness.layer));
    }
  );
});

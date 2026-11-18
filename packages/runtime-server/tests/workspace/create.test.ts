import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import { Workspace, WorkspaceName } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import { WorkspaceCreationOperations } from "#capabilities/workspace";

import { seedUser } from "../../seed/user.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asUser, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("creating a Workspace", () => {
  it.effect.each([
    [
      "taken by another Workspace",
      () => seedWorkspace().pipe(Effect.map((workspace) => workspace.slug)),
    ],
    ["reserved by an app route", () => Effect.succeed(Slug.make("login"))],
  ] as const)(
    "with a slug %s fails without side effects",
    ([, unavailableSlug]) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const slug = yield* unavailableSlug();
        const creator = yield* seedUser();

        const workspacesBefore = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute();

        const error = yield* WorkspaceCreationOperations.pipe(
          Effect.flatMap((workspaceCreationOperations) =>
            workspaceCreationOperations.create(
              Workspace.make({
                logoFileId: null,
                id: WorkspaceId.make(generateUuid()),
                name: WorkspaceName.make("New workspace"),
                slug,
                timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
              })
            )
          ),
          asUser(creator),
          Effect.flip
        );

        expect(error._tag).toBe("workspace/WorkspaceSlugTakenError");

        const rows = yield* database.drizzle
          .select()
          .from(workspacesTable)
          .execute();

        expect(rows).toStrictEqual(workspacesBefore);

        const memberships = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(eq(workspaceMembersTable.userId, creator.id))
          .execute();

        expect(memberships).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

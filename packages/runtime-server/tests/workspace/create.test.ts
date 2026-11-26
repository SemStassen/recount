import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import {
  CreateWorkspaceCommand,
  WorkspaceName,
} from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import { seedUser } from "../../seed/user.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAsUser, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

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

        const error = yield* dispatchAsUser(creator)(
          CreateWorkspaceCommand.make({
            name: WorkspaceName.make("New workspace"),
            slug,
            timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
          })
        ).pipe(Effect.flip);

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

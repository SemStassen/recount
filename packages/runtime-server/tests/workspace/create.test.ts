import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable, workspacesTable } from "@recount/db";
import {
  CreateWorkspaceCommand,
  WorkspaceName,
} from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Exit } from "effect";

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
              CreateWorkspaceCommand.make({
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

  it.effect(
    "returns the existing Workspace when the creator retries the same CreateWorkspaceCommand",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const creator = yield* seedUser();
        const otherUser = yield* seedUser();

        const command = CreateWorkspaceCommand.make({
          name: WorkspaceName.make("Acme Studio"),
          slug: Slug.make("acme-studio"),
          timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
        });

        const createAs = (
          user: typeof creator,
          input: CreateWorkspaceCommand
        ) =>
          WorkspaceCreationOperations.pipe(
            Effect.flatMap((operations) => operations.create(input)),
            asUser(user)
          );

        const first = yield* createAs(creator, command);
        const retry = yield* createAs(creator, command);

        expect(retry).toStrictEqual(first);

        const memberships = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .where(eq(workspaceMembersTable.workspaceId, first.id))
          .execute();

        expect(memberships).toHaveLength(1);

        const crossUserExit = yield* Effect.exit(
          createAs(
            otherUser,
            CreateWorkspaceCommand.make({
              workspaceId: command.workspaceId,
              name: WorkspaceName.make("Hijack"),
              slug: Slug.make("hijack-studio"),
              timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
            })
          )
        );

        expect(Exit.hasDies(crossUserExit)).toBe(true);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

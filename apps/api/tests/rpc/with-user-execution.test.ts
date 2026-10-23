import {
  Database,
  sessionsTable,
  usersTable,
  workspaceMembersTable,
} from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { Workspace } from "@recount/domain/workspace";
import {
  generateUUID,
  SessionId,
  Slug,
  UserActor,
  WorkspaceId,
} from "@recount/kernel";
import {
  makeUserActorFixture,
  makeUserFixture,
} from "@recount/runtime-server/tests/fixtures/user";
import { WorkspaceCreationOperations } from "@recount/runtime-server/workspace";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { withUserExecution } from "../../src/rpc/with-user-execution.ts";

const createWorkspace = withUserExecution(
  Effect.fn("test.createWorkspace")(function* (workspace: Workspace) {
    const workspaceCreationOperations = yield* WorkspaceCreationOperations;

    return yield* workspaceCreationOperations.create(workspace);
  })
);

describe(withUserExecution, () => {
  it("lets users without a membership create Workspaces they then own, binding reused handlers to each user and session", async () => {
    const firstUser = makeUserFixture({ fullName: "Alice First" });
    const secondUser = makeUserFixture({ fullName: "Bob Second" });
    const firstSessionId = SessionId.make(generateUUID());
    const secondSessionId = SessionId.make(generateUUID());

    const firstWorkspace = Workspace.make({
      id: WorkspaceId.make(generateUUID()),
      name: "First workspace",
      slug: Slug.make("first-workspace"),
    });

    const secondWorkspace = Workspace.make({
      id: WorkspaceId.make(generateUUID()),
      name: "Second workspace",
      slug: Slug.make("second-workspace"),
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const database = yield* Database;
        yield* database.drizzle
          .insert(usersTable)
          .values(
            [firstUser, secondUser].map(
              ({ id, fullName, email, emailVerified }) => ({
                id,
                fullName,
                email,
                emailVerified,
              })
            )
          )
          .execute();
        yield* database.drizzle
          .insert(sessionsTable)
          .values(
            [
              { id: firstSessionId, userId: firstUser.id },
              { id: secondSessionId, userId: secondUser.id },
            ].map((session) => ({
              ...session,
              sessionToken: generateUUID(),
              expiresAt: new Date("2100-01-01"),
              ipAddress: "127.0.0.1",
              userAgent: "test",
            }))
          )
          .execute();

        for (const [user, sessionId, workspace] of [
          [firstUser, firstSessionId, firstWorkspace],
          [secondUser, secondSessionId, secondWorkspace],
        ] as const) {
          yield* createWorkspace(workspace).pipe(
            Effect.provideService(
              UserActor,
              makeUserActorFixture(user, { sessionId })
            )
          );
        }

        const members = yield* database.drizzle
          .select()
          .from(workspaceMembersTable)
          .execute();

        expect(members).toHaveLength(2);
        expect(members).toStrictEqual(
          expect.arrayContaining([
            expect.objectContaining({
              workspaceId: firstWorkspace.id,
              userId: firstUser.id,
              username: "Alice",
              role: "owner",
            }),
            expect.objectContaining({
              workspaceId: secondWorkspace.id,
              userId: secondUser.id,
              username: "Bob",
              role: "owner",
            }),
          ])
        );

        const sessions = yield* database.drizzle
          .select()
          .from(sessionsTable)
          .execute();

        expect(sessions).toStrictEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: firstSessionId,
              lastActiveWorkspaceId: firstWorkspace.id,
            }),
            expect.objectContaining({
              id: secondSessionId,
              lastActiveWorkspaceId: secondWorkspace.id,
            }),
          ])
        );
      }).pipe(Effect.provide(pgliteDatabaseLayer))
    );
  });
});

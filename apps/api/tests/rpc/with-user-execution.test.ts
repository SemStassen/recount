import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { Workspace } from "@recount/domain/workspace";
import {
  generateUUID,
  SessionId,
  Slug,
  UserActor,
  WorkspaceId,
} from "@recount/kernel";
import { makeUserActor } from "@recount/runtime-server/tests/fixtures/user-actor";
import { RuntimeTestLayer } from "@recount/runtime-server/tests/harness/runtime";
import { seedUser } from "@recount/runtime-server/tests/seed/user";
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
        const firstCreator = yield* seedUser({ fullName: "Alice First" });
        const secondCreator = yield* seedUser({ fullName: "Bob Second" });

        yield* database.drizzle
          .insert(sessionsTable)
          .values(
            [
              { id: firstSessionId, userId: firstCreator.id },
              { id: secondSessionId, userId: secondCreator.id },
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
          [firstCreator, firstSessionId, firstWorkspace],
          [secondCreator, secondSessionId, secondWorkspace],
        ] as const) {
          yield* createWorkspace(workspace).pipe(
            Effect.provideService(UserActor, makeUserActor(user, { sessionId }))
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
              userId: firstCreator.id,
              username: "Alice",
              role: "owner",
            }),
            expect.objectContaining({
              workspaceId: secondWorkspace.id,
              userId: secondCreator.id,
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
      }).pipe(Effect.provide(RuntimeTestLayer))
    );
  });
});

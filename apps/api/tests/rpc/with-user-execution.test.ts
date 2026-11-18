import { describe, expect, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import { Workspace, WorkspaceName } from "@recount/domain/workspace";
import {
  generateUuid,
  SessionId,
  Slug,
  UserActor,
  WorkspaceId,
} from "@recount/kernel";
import { seedUser } from "@recount/runtime-server/seed/user";
import { makeUserActor } from "@recount/runtime-server/tests/fixtures/user-actor";
import { pgliteRuntimeTestLayer } from "@recount/runtime-server/tests/harness/runtime";
import { WorkspaceCreationOperations } from "@recount/runtime-server/workspace";
import { DateTime, Effect } from "effect";

import { withUserExecution } from "../../src/rpc/with-user-execution.ts";

const createWorkspace = Effect.fn("test.createWorkspace")(function* (
  workspace: Workspace
) {
  const workspaceCreationOperations = yield* WorkspaceCreationOperations;

  return yield* workspaceCreationOperations.create(workspace);
}, withUserExecution);

describe(withUserExecution, () => {
  it.effect(
    "lets users without a membership create Workspaces they then own, binding reused handlers to each user and session",
    () =>
      Effect.gen(function* () {
        const firstSessionId = SessionId.make(generateUuid());
        const secondSessionId = SessionId.make(generateUuid());

        const firstWorkspace = Workspace.make({
          logoFileId: null,
          id: WorkspaceId.make(generateUuid()),
          name: WorkspaceName.make("First workspace"),
          slug: Slug.make("first-workspace"),
          timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
        });

        const secondWorkspace = Workspace.make({
          logoFileId: null,
          id: WorkspaceId.make(generateUuid()),
          name: WorkspaceName.make("Second workspace"),
          slug: Slug.make("second-workspace"),
          timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
        });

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
              sessionToken: generateUuid(),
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
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

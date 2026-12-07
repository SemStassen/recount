import { describe, expect, it } from "@effect/vitest";
import { Database, sessionsTable, workspaceMembersTable } from "@recount/db";
import {
  generateUuid,
  SessionId,
  Transaction,
  UserActor,
  WorkspaceAccessDeniedError,
} from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect } from "effect";

import { SessionOperations } from "#capabilities/identity";

import {
  seedUserWithWorkspaceMembership,
  seedWorkspaceMember,
} from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { userExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const setupSessionContext = Effect.fnUntraced(function* () {
  const database = yield* Database;
  const activeWorkspace = yield* seedWorkspace();

  const activeMember = yield* seedUserWithWorkspaceMembership({
    workspace: activeWorkspace,
    role: "member",
  });

  const sessionId = SessionId.make(generateUuid());
  const now = yield* DateTime.now;
  const expiresAt = DateTime.toDateUtc(DateTime.add(now, { days: 7 }));

  yield* database.drizzle
    .insert(sessionsTable)
    .values({
      id: sessionId,
      userId: activeMember.user.id,
      sessionToken: generateUuid(),
      expiresAt,
      ipAddress: "127.0.0.1",
      userAgent: "recount-test",
    })
    .execute();

  const setLastActiveWorkspace = (workspaceId: WorkspaceId) =>
    SessionOperations.pipe(
      Effect.flatMap((sessionOperations) =>
        sessionOperations.setLastActiveWorkspace(workspaceId)
      ),
      Effect.provide(userExecutionLayer),
      Effect.provideService(
        UserActor,
        makeUserActor(activeMember.user, { sessionId })
      )
    );

  const readLastActiveWorkspaceId = () =>
    database.drizzle
      .select({
        lastActiveWorkspaceId: sessionsTable.lastActiveWorkspaceId,
      })
      .from(sessionsTable)
      .where(eq(sessionsTable.id, sessionId))
      .execute()
      .pipe(Effect.map(([row]) => row?.lastActiveWorkspaceId ?? null));

  return {
    activeWorkspace,
    activeMember,
    setLastActiveWorkspace,
    readLastActiveWorkspaceId,
  };
});

describe("SessionOperations.setLastActiveWorkspace", () => {
  it.effect("updates the session for an active Workspace Member", () =>
    Effect.gen(function* () {
      const {
        activeWorkspace,
        setLastActiveWorkspace,
        readLastActiveWorkspaceId,
      } = yield* setupSessionContext();

      yield* setLastActiveWorkspace(activeWorkspace.id);

      expect(yield* readLastActiveWorkspaceId()).toBe(activeWorkspace.id);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a non-member without modifying the session", () =>
    Effect.gen(function* () {
      const {
        activeWorkspace,
        setLastActiveWorkspace,
        readLastActiveWorkspaceId,
      } = yield* setupSessionContext();

      const otherWorkspace = yield* seedWorkspace();

      yield* setLastActiveWorkspace(activeWorkspace.id);

      const error = yield* setLastActiveWorkspace(otherWorkspace.id).pipe(
        Effect.flip
      );

      expect(error).toStrictEqual(
        new WorkspaceAccessDeniedError({ workspaceId: otherWorkspace.id })
      );
      expect(yield* readLastActiveWorkspaceId()).toBe(activeWorkspace.id);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses an inactive Workspace Member without modifying the session",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;

        const {
          activeWorkspace,
          activeMember,
          setLastActiveWorkspace,
          readLastActiveWorkspaceId,
        } = yield* setupSessionContext();

        const inactiveWorkspace = yield* seedWorkspace();

        const inactiveMember = yield* seedWorkspaceMember({
          workspace: inactiveWorkspace,
          user: activeMember.user,
          role: "member",
        });

        yield* transaction.withTransaction(inactiveWorkspace.id)(
          database.drizzle
            .update(workspaceMembersTable)
            .set({ status: "inactive", role: null })
            .where(
              eq(
                workspaceMembersTable.id,
                inactiveMember.activeWorkspaceMember.id
              )
            )
            .execute()
        );

        yield* setLastActiveWorkspace(activeWorkspace.id);

        const error = yield* setLastActiveWorkspace(inactiveWorkspace.id).pipe(
          Effect.flip
        );

        expect(error).toStrictEqual(
          new WorkspaceAccessDeniedError({ workspaceId: inactiveWorkspace.id })
        );
        expect(yield* readLastActiveWorkspaceId()).toBe(activeWorkspace.id);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

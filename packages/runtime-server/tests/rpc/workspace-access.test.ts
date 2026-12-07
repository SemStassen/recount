import { describe, expect, it } from "@effect/vitest";
import { Database, filesTable, workspaceMembersTable } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { makeCommandEnvelope } from "@recount/domain/command";
import { CreateFileCommand } from "@recount/domain/file";
import { Transaction, WorkspaceAccessDeniedError } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Effect, Fiber, Latch } from "effect";
import { HttpApiError } from "effect/http-api";

import { FileStorage } from "#file-storage";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import {
  makeSignedUpload,
  pgliteRuntimeTestLayer,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

describe("Workspace access", () => {
  it.effect("refuses a Workspace the user is not a Workspace Member of", () =>
    Effect.gen(function* () {
      const { user } = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "owner",
      });

      const otherWorkspace = yield* seedWorkspace();

      const client = yield* appRpcClientAs(user);

      const error = yield* client["project/list"](
        undefined,
        inWorkspace(otherWorkspace.id)
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new WorkspaceAccessDeniedError({ workspaceId: otherWorkspace.id })
      );
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a Workspace request without a Workspace header", () =>
    Effect.gen(function* () {
      const { user } = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "owner",
      });

      const client = yield* appRpcClientAs(user);

      const error = yield* client["project/list"]().pipe(Effect.flip);

      expect(error).toBeInstanceOf(HttpApiError.BadRequest);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "refuses a Server-only Command RPC when a Workspace Member is suspended after middleware resolves",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const workspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* appRpcClientAs(workspaceMember.user);
        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* lockHeld.open;
              yield* releaseLock.await;

              yield* database.drizzle
                .update(workspaceMembersTable)
                .set({ status: "inactive", role: null })
                .where(
                  eq(
                    workspaceMembersTable.id,
                    workspaceMember.activeWorkspaceMember.id
                  )
                )
                .execute()
                .pipe(Effect.orDie);
            })
          )
        );

        yield* lockHeld.await;

        const inFlightServerOnlyCommand = yield* Effect.forkScoped(
          client["file/CreateFile"](
            makeCommandEnvelope(
              CreateFileCommand.make({ contentType: "image/png" })
            ),
            inWorkspace(workspace.id)
          )
        );

        yield* untilAdvisoryLockWaiters(1);
        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);

        const error = yield* Fiber.join(inFlightServerOnlyCommand).pipe(
          Effect.flip
        );

        expect(error).toStrictEqual(
          new WorkspaceAccessDeniedError({ workspaceId: workspace.id })
        );

        const rows = yield* database.drizzle
          .select()
          .from(filesTable)
          .execute();

        expect(rows).toStrictEqual([]);
      }).pipe(
        Effect.scoped,
        Effect.provideService(
          FileStorage,
          FileStorage.of({
            createSignedUploadUrl: ({ key }) =>
              makeSignedUpload(`https://files.test/${key}`),
            get: () => Effect.die(new Error("Unexpected file read")),
          })
        ),
        Effect.provide(postgresRuntimeTestLayer)
      )
  );
});

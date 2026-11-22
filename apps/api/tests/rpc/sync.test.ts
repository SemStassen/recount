import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import {
  ClientName,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import { CreateTimeEntryCommand } from "@recount/domain/time-entry";
import {
  ActivityId,
  ClientId,
  generateUuid,
  UserActor,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc";
import {
  SessionRpcMiddleware,
  WorkspaceRpcMiddleware,
} from "@recount/protocol/rpc/middleware";
import { seedWorkspace } from "@recount/runtime-server/seed/workspace";
import { seedUserWithWorkspaceMembership } from "@recount/runtime-server/seed/workspace-member";
import { makeUserActor } from "@recount/runtime-server/tests/fixtures/user-actor";
import { pgliteRuntimeTestLayer } from "@recount/runtime-server/tests/harness/runtime";
import { DateTime, Effect, Exit, Layer } from "effect";
import { RpcTest } from "effect/rpc";

import { syncRpcHandlersLayer } from "../../src/rpc/sync.ts";

const makeOwnerClient = Effect.fnUntraced(function* () {
  const { user, actor } = yield* seedUserWithWorkspaceMembership({
    workspace: yield* seedWorkspace(),
    role: "owner",
  });

  return yield* RpcTest.makeClient(SyncRpcs).pipe(
    Effect.provide([
      syncRpcHandlersLayer,
      Layer.succeed(
        SessionRpcMiddleware,
        SessionRpcMiddleware.of((effect) =>
          effect.pipe(Effect.provideService(UserActor, makeUserActor(user)))
        )
      ),
      Layer.succeed(
        WorkspaceRpcMiddleware,
        WorkspaceRpcMiddleware.of((effect) =>
          effect.pipe(Effect.provideService(WorkspaceActor, actor))
        )
      ),
    ])
  );
});

describe("sync/push", () => {
  it.effect(
    "answers each Command and applies the Commands after a rejected one",
    () =>
      Effect.gen(function* () {
        const client = yield* makeOwnerClient();

        const rejectedCommand = DeleteClientCommand.make({
          input: { id: ClientId.make(generateUuid()) },
        });

        const [rejected, applied] = yield* client["sync/push"]({
          commands: [
            rejectedCommand,
            CreateClientCommand.make({
              input: { name: ClientName.make("Acme") },
            }),
          ],
        });

        expect(rejected).toStrictEqual(
          CommandOutcome.cases.Rejected.make({
            commandId: rejectedCommand.commandId,
            error: new ClientNotFoundError({
              clientId: rejectedCommand.input.id,
            }),
          })
        );
        expect(applied?._tag).toBe("Applied");
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses the whole push when one interval ends before it starts",
    () =>
      Effect.gen(function* () {
        const client = yield* makeOwnerClient();

        const exit = yield* client["sync/push"]({
          commands: [
            CreateClientCommand.make({
              input: { name: ClientName.make("Acme") },
            }),
            CreateTimeEntryCommand.make(
              {
                input: {
                  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
                  activityId: ActivityId.make(generateUuid()),
                  interval: {
                    start: DateTime.makeUnsafe("2026-10-02T10:00:00Z"),
                    end: DateTime.makeUnsafe("2026-10-02T09:00:00Z"),
                  },
                },
              },
              { disableChecks: true }
            ),
          ],
        }).pipe(Effect.exit);

        expect(Exit.hasDies(exit)).toBe(true);

        const database = yield* Database;

        const logged = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(logged).toStrictEqual([]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});

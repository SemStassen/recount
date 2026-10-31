import { describe, expect, it } from "@effect/vitest";
import {
  ClientName,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import {
  ClientId,
  generateUuid,
  UserActor,
  WorkspaceActor,
} from "@recount/kernel";
import { CommandOutcome, SyncRpcs } from "@recount/protocol/rpc/v1";
import {
  SessionRpcMiddleware,
  WorkspaceRpcMiddleware,
} from "@recount/protocol/rpc/v1/middleware";
import { seedWorkspace } from "@recount/runtime-server/seed/workspace";
import { seedUserWithWorkspaceMembership } from "@recount/runtime-server/seed/workspace-member";
import { makeUserActor } from "@recount/runtime-server/tests/fixtures/user-actor";
import { pgliteRuntimeTestLayer } from "@recount/runtime-server/tests/harness/runtime";
import { Effect, Layer } from "effect";
import { RpcTest } from "effect/rpc";

import { syncRpcHandlersLayer } from "../../src/rpc/sync.ts";

describe("v1/sync/push", () => {
  it.effect(
    "answers each Command and applies the Commands after a rejected one",
    () =>
      Effect.gen(function* () {
        const { user, actor } = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "owner",
        });

        const client = yield* RpcTest.makeClient(SyncRpcs).pipe(
          Effect.provide(
            Layer.mergeAll(
              syncRpcHandlersLayer,
              Layer.succeed(
                SessionRpcMiddleware,
                SessionRpcMiddleware.of((effect) =>
                  effect.pipe(
                    Effect.provideService(UserActor, makeUserActor(user))
                  )
                )
              ),
              Layer.succeed(
                WorkspaceRpcMiddleware,
                WorkspaceRpcMiddleware.of((effect) =>
                  effect.pipe(Effect.provideService(WorkspaceActor, actor))
                )
              )
            )
          )
        );

        const rejectedCommand = DeleteClientCommand.make({
          input: { id: ClientId.make(generateUuid()) },
        });

        const [rejected, accepted] = yield* client["v1/sync/push"]({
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
        expect(accepted?._tag).toBe("Accepted");
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});

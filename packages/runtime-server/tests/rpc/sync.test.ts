import { describe, expect, it } from "@effect/vitest";
import {
  ClientName,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import { ClientId, generateUuid } from "@recount/kernel";
import { CommandOutcome } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("sync/push", () => {
  it.effect(
    "answers each Command and applies the Commands after a rejected one",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(user);

        const rejectedCommand = DeleteClientCommand.make({
          input: { id: ClientId.make(generateUuid()) },
        });

        const [rejected, applied] = yield* client["sync/push"](
          {
            commands: [
              rejectedCommand,
              CreateClientCommand.make({
                input: { name: ClientName.make("Acme") },
              }),
            ],
          },
          inWorkspace(workspace.id)
        );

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
});

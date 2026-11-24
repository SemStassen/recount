import { describe, expect, it } from "@effect/vitest";
import {
  ClientName,
  ClientNotFoundError,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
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
          clientId: ClientId.make(generateUuid()),
        });

        const rejected = WorkspaceCommandEnvelope.make({
          command: rejectedCommand,
        });

        const [rejectedOutcome, appliedOutcome] = yield* client["sync/push"](
          {
            commands: [
              rejected,
              WorkspaceCommandEnvelope.make({
                command: CreateClientCommand.make({
                  name: ClientName.make("Acme"),
                }),
              }),
            ],
          },
          inWorkspace(workspace.id)
        );

        expect(rejectedOutcome).toStrictEqual(
          CommandOutcome.cases.Rejected.make({
            commandId: rejected.commandId,
            error: new ClientNotFoundError({
              clientId: rejectedCommand.clientId,
            }),
          })
        );
        expect(appliedOutcome?._tag).toBe("Applied");
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});

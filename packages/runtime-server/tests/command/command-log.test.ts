import { describe, expect, it } from "@effect/vitest";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import { CommandEnvelope, makeCommandEnvelope } from "@recount/domain/command";
import { SendWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import { AuthorizationError, EmailAddress } from "@recount/kernel";
import { Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { loggedCommands } from "../harness/command-log.ts";
import {
  deliverAsWorkspaceMember,
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ name: ClientName.make(name) });

describe(WorkspaceCommandDispatcher, () => {
  it.effect(
    "applies a Sync Command once and logs it with its actor and result",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const command = createClient("Acme");
        const envelope = makeCommandEnvelope(command);

        const [first, retry] = yield* Effect.all([
          deliverAsWorkspaceMember(owner)(envelope),
          deliverAsWorkspaceMember(owner)(envelope),
        ]);

        expect(first).toMatchObject({ id: command.clientId, name: "Acme" });
        expect(retry).toStrictEqual(first);

        const logged = yield* loggedCommands();

        expect(logged).toHaveLength(1);
        expect(logged[0]).toMatchObject({
          workspaceId: workspace.id,
          workspaceMemberId: owner.activeWorkspaceMember.id,
          commandId: envelope.commandId,
          tag: "client/CreateClient",
          command: { clientId: command.clientId, name: "Acme" },
          via: owner.actor.via,
          result: { id: command.clientId, name: "Acme", archivedAt: null },
        });
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps the Command ids of each Workspace apart", () =>
    Effect.gen(function* () {
      const [first, second] = yield* Effect.all([
        seedWorkspace(),
        seedWorkspace(),
      ]);

      const [firstOwner, secondOwner] = yield* Effect.all([
        seedUserWithWorkspaceMembership({ workspace: first, role: "owner" }),
        seedUserWithWorkspaceMembership({ workspace: second, role: "owner" }),
      ]);

      const envelope = makeCommandEnvelope(createClient("Acme"));

      // A client of the second Workspace sends a Command id that the first Workspace holds.
      const reused = CommandEnvelope.make({
        commandId: envelope.commandId,
        command: createClient("Globex"),
      });

      yield* deliverAsWorkspaceMember(firstOwner)(envelope);

      const result = yield* deliverAsWorkspaceMember(secondOwner)(reused);

      expect(result).toMatchObject({ name: "Globex" });

      const logged = yield* loggedCommands();

      expect(logged.map(({ workspaceId }) => workspaceId)).toStrictEqual([
        first.id,
        second.id,
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "answers the stored result for the same id, member and tag even when the payload differs",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const envelope = makeCommandEnvelope(createClient("Acme"));

        const first = yield* deliverAsWorkspaceMember(owner)(envelope);

        const replay = yield* deliverAsWorkspaceMember(owner)(
          CommandEnvelope.make({
            commandId: envelope.commandId,
            command: createClient("Globex"),
          })
        );

        expect(replay).toStrictEqual(first);
        expect(yield* loggedCommands()).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses a Sync Command that the role may not run and logs nothing",
    () =>
      Effect.gen(function* () {
        const member = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "member",
        });

        const error = yield* dispatchAsWorkspaceMember(member)(
          createClient("Acme")
        ).pipe(Effect.flip);

        expect(error).toStrictEqual(
          new AuthorizationError({ permission: "manageClients" })
        );
        expect(yield* loggedCommands()).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses an Action that the role may not run and logs nothing",
    () =>
      Effect.gen(function* () {
        const member = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "member",
        });

        const error = yield* dispatchAsWorkspaceMember(member)(
          SendWorkspaceInvitationCommand.make({
            email: EmailAddress.make("invitee@example.com"),
          })
        ).pipe(Effect.flip);

        expect(error).toStrictEqual(
          new AuthorizationError({ permission: "manageWorkspaceMembers" })
        );
        expect(yield* loggedCommands()).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

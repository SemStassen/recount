import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import {
  ClientName,
  CreateClientCommand,
  DeleteClientCommand,
} from "@recount/domain/client";
import { CommandEnvelope, makeCommandEnvelope } from "@recount/domain/command";
import {
  DeleteProjectCommand,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { CommandConflictError, generateUuid, ProjectId } from "@recount/kernel";
import { Effect } from "effect";

import { WorkspaceCommandDispatcher } from "#command";

import { seedClient } from "../../seed/client.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  deliverAs,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const loggedCommands = Effect.fnUntraced(function* () {
  const database = yield* Database;

  return yield* database.drizzle.select().from(commandLogTable).execute();
});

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
          deliverAs(owner)(envelope),
          deliverAs(owner)(envelope),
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

      yield* deliverAs(firstOwner)(envelope);

      const result = yield* deliverAs(secondOwner)(reused);

      expect(result).toMatchObject({ name: "Globex" });

      const logged = yield* loggedCommands();

      expect(logged.map(({ workspaceId }) => workspaceId)).toStrictEqual([
        first.id,
        second.id,
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "refuses a Command id that the Workspace used under a different tag or member",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const envelope = makeCommandEnvelope(createClient("Acme"));

        yield* deliverAs(owner)(envelope);

        const { commandId } = envelope;

        const otherTag = yield* deliverAs(owner)(
          CommandEnvelope.make({
            commandId,
            command: DeleteProjectCommand.make({
              projectId: ProjectId.make(generateUuid()),
            }),
          })
        ).pipe(Effect.flip);

        const otherMember = yield* deliverAs(admin)(envelope).pipe(Effect.flip);

        expect([otherTag, otherMember]).toStrictEqual([
          new CommandConflictError({ commandId }),
          new CommandConflictError({ commandId }),
        ]);
        expect(yield* loggedCommands()).toHaveLength(1);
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

        const first = yield* deliverAs(owner)(envelope);

        const replay = yield* deliverAs(owner)(
          CommandEnvelope.make({
            commandId: envelope.commandId,
            command: createClient("Globex"),
          })
        );

        expect(replay).toStrictEqual(first);
        expect(yield* loggedCommands()).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("replays a Command that answers with no result", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const client = yield* seedClient({ workspace });

      const envelope = makeCommandEnvelope(
        DeleteClientCommand.make({ clientId: client.id })
      );

      const [first, replay] = yield* Effect.all([
        deliverAs(owner)(envelope),
        deliverAs(owner)(envelope),
      ]);

      expect([first, replay]).toStrictEqual([undefined, undefined]);
      expect(yield* loggedCommands()).toHaveLength(1);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("logs nothing for a rejected Command", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAs(owner)(
        DeleteProjectCommand.make({ projectId: ProjectId.make(generateUuid()) })
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(ProjectNotFoundError);
      const logged = yield* loggedCommands();
      expect(logged).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

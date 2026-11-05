import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { asDatabaseOwner } from "@recount/db/tests/harness/database-owner";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import {
  DeleteProjectCommand,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { generateUuid, ProjectId } from "@recount/kernel";
import { Effect } from "effect";

import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const loggedCommands = Effect.fnUntraced(function* () {
  const database = yield* Database;

  return yield* database.drizzle
    .select()
    .from(commandLogTable)
    .execute()
    .pipe(asDatabaseOwner);
});

describe(CommandDispatcher, () => {
  it.effect("applies a Command once and logs it for the acting member", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const command = CreateClientCommand.make({
        input: {
          name: ClientName.make("Acme"),
        },
      });

      const [first, retry] = yield* Effect.gen(function* () {
        const commandDispatcher = yield* CommandDispatcher;

        return yield* Effect.all([
          commandDispatcher.dispatch(command),
          commandDispatcher.dispatch(command),
        ]);
      }).pipe(asMember(owner));

      expect(first).toBe("Applied");
      expect(retry).toBe("Duplicate");

      const logged = yield* loggedCommands();

      expect(logged).toHaveLength(1);
      expect(logged[0]).toMatchObject({
        workspaceId: workspace.id,
        workspaceMemberId: owner.member.id,
        commandId: command.commandId,
        tag: "client/CreateClient",
        input: { id: command.input.id, name: "Acme" },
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

      const command = CreateClientCommand.make({
        input: { name: ClientName.make("Acme") },
      });

      // A client of the second Workspace sends a Command id that the first Workspace holds.
      const reused = CreateClientCommand.make({
        commandId: command.commandId,
        input: { name: ClientName.make("Globex") },
      });

      yield* dispatchAs(firstOwner)(command);

      const receipt = yield* dispatchAs(secondOwner)(reused);

      expect(receipt).toBe("Applied");

      const logged = yield* loggedCommands();

      expect(logged.map(({ workspaceId }) => workspaceId)).toStrictEqual([
        first.id,
        second.id,
      ]);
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
        DeleteProjectCommand.make({
          input: { id: ProjectId.make(generateUuid()) },
        })
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(ProjectNotFoundError);
      const logged = yield* loggedCommands();
      expect(logged).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { Effect, Fiber, Latch } from "effect";

import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ApplyImportCommand } from "../../src/capabilities/import/index.ts";
import {
  asMember,
  dispatchAs,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ input: { name: ClientName.make(name) } });

describe("Command Log order", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "appends the Commands of one Workspace in commit order",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const firstLogged = yield* Latch.make();
        const commitFirst = yield* Latch.make();

        // The first Command is logged but not committed, so the second one must wait for it.
        const first = yield* Effect.forkScoped(
          Effect.gen(function* () {
            const commandDispatcher = yield* CommandDispatcher;

            return yield* commandDispatcher.withTransaction(
              ApplyImportCommand,
              Effect.fnUntraced(function* (dispatch) {
                yield* dispatch(createClient("Acme"));

                yield* firstLogged.open;
                yield* commitFirst.await;
              })
            );
          }).pipe(asMember(owner))
        );

        yield* firstLogged.await;

        const second = yield* Effect.forkScoped(
          CommandDispatcher.pipe(
            Effect.flatMap((commandDispatcher) =>
              commandDispatcher.dispatch(createClient("Globex"))
            ),
            asMember(owner)
          )
        );

        yield* untilAdvisoryLockWaiters(1);

        yield* commitFirst.open;

        yield* Fiber.join(first);
        yield* Fiber.join(second);

        const database = yield* Database;

        const logged = yield* database.drizzle
          .select({ input: commandLogTable.input })
          .from(commandLogTable)
          .orderBy(commandLogTable.seq)
          .execute();

        expect(logged).toMatchObject([
          { input: { name: "Acme" } },
          { input: { name: "Globex" } },
        ]);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer)),
    { timeout: 15_000 }
  );

  it.live(
    "applies one of two concurrent pushes of the same Command",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "owner",
        });

        const command = createClient("Acme");

        const receipts = yield* Effect.all(
          [dispatchAs(owner)(command), dispatchAs(owner)(command)],
          { concurrency: 2 }
        );

        const database = yield* Database;

        expect(receipts.toSorted()).toStrictEqual(["Applied", "Duplicate"]);

        const rows = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(rows).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer)),
    { timeout: 15_000 }
  );
});

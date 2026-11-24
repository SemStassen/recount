import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import { Transaction } from "@recount/kernel";
import { Effect, Fiber, Latch } from "effect";

import { CommandLog } from "#command-log";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  deliverAs,
  dispatchAs,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ name: ClientName.make(name) });

describe("Command Log order", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live("appends the Commands of one Workspace in commit order", () =>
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
          const transaction = yield* Transaction;
          const commandLog = yield* CommandLog;

          yield* transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* commandLog.append(
                WorkspaceCommandEnvelope.make({ command: createClient("Acme") })
              );

              yield* firstLogged.open;
              yield* commitFirst.await;
            })
          );
        }).pipe(Effect.provide(CommandLog.layer), asWorkspaceMember(owner))
      );

      yield* firstLogged.await;

      const second = yield* Effect.forkScoped(
        dispatchAs(owner)(createClient("Globex"))
      );

      yield* untilAdvisoryLockWaiters(1);

      yield* commitFirst.open;

      yield* Fiber.join(first);
      yield* Fiber.join(second);

      const database = yield* Database;

      const logged = yield* database.drizzle
        .select({ command: commandLogTable.command })
        .from(commandLogTable)
        .orderBy(commandLogTable.seq)
        .execute();

      expect(logged).toMatchObject([
        { command: { name: "Acme" } },
        { command: { name: "Globex" } },
      ]);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live("applies one of two concurrent pushes of the same Command", () =>
    Effect.gen(function* () {
      const owner = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "owner",
      });

      const envelope = WorkspaceCommandEnvelope.make({
        command: createClient("Acme"),
      });

      const results = yield* Effect.all(
        [deliverAs(owner)(envelope), deliverAs(owner)(envelope)],
        { concurrency: 2 }
      );

      const database = yield* Database;

      expect(results).toStrictEqual([null, null]);

      const rows = yield* database.drizzle
        .select()
        .from(commandLogTable)
        .execute();

      expect(rows).toHaveLength(1);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});

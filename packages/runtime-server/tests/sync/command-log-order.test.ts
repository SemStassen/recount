import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { asDatabaseOwner } from "@recount/db/tests/harness/database-owner";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { Transaction } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Effect, Fiber, Latch, Schedule } from "effect";

import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asMember,
  dispatchAs,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ input: { name: ClientName.make(name) } });

// Polls Postgres until this many transactions wait for an advisory lock.
const untilAdvisoryLockWaiters = Effect.fnUntraced(function* (count: number) {
  const database = yield* Database;

  yield* database.drizzle
    .execute<{ waiting: number }>(
      sql`
        select count(*)::int as waiting from pg_locks
        join pg_database on pg_database.oid = pg_locks.database
        where datname = current_database() and locktype = 'advisory' and not granted
      `,
      "objects"
    )
    .pipe(
      Effect.orDie,
      Effect.repeat({
        schedule: Schedule.spaced("20 millis"),
        until: ([row]) => row?.waiting === count,
      }),
      Effect.timeoutOrElse({
        duration: "5 seconds",
        orElse: () =>
          Effect.die(new Error(`Expected ${count} waiting transactions.`)),
      })
    );
});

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
            const transaction = yield* Transaction;
            const commandDispatcher = yield* CommandDispatcher;

            return yield* transaction.run(
              Effect.gen(function* () {
                yield* commandDispatcher.dispatch(createClient("Acme"));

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
          .execute()
          .pipe(asDatabaseOwner);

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
          .execute()
          .pipe(asDatabaseOwner);

        expect(rows).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer)),
    { timeout: 15_000 }
  );

  it.live(
    "holds the write order before work in Command order takes any row lock",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "owner",
        });

        const started = yield* Latch.make();
        const finish = yield* Latch.make();

        const work = yield* Effect.forkScoped(
          Effect.gen(function* () {
            const commandDispatcher = yield* CommandDispatcher;

            yield* commandDispatcher.runWithin(
              CreateClientCommand,
              Effect.fnUntraced(function* () {
                yield* started.open;
                yield* finish.await;
              })
            );
          }).pipe(asMember(owner))
        );

        yield* started.await;

        const push = yield* Effect.forkScoped(
          dispatchAs(owner)(createClient("Acme"))
        );

        yield* untilAdvisoryLockWaiters(1);
        yield* finish.open;
        yield* Fiber.join(work);

        const pushResult = yield* Fiber.join(push);
        expect(pushResult).toBe("Applied");
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer)),
    { timeout: 15_000 }
  );
});

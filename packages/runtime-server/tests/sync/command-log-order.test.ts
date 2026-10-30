import { describe, expect, it } from "@effect/vitest";
import { Database } from "@recount/db";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { Transaction } from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Effect, Fiber, Latch, Schedule } from "effect";

import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asMember, postgresRuntimeTestLayer } from "../harness/runtime.ts";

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

        const database = yield* Database;
        const firstLogged = yield* Latch.make();
        const commitFirst = yield* Latch.make();

        // The first Command is logged but not committed, so the second one must wait for it.
        const first = yield* Effect.forkScoped(
          Effect.gen(function* () {
            const transaction = yield* Transaction;
            const commandDispatcher = yield* CommandDispatcher;

            return yield* transaction.run(
              Effect.gen(function* () {
                const receipt = yield* commandDispatcher.dispatch(
                  createClient("Acme")
                );

                yield* firstLogged.open;
                yield* commitFirst.await;

                return receipt;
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
              until: ([row]) => row?.waiting === 1,
            }),
            Effect.timeoutOrElse({
              duration: "5 seconds",
              orElse: () =>
                Effect.die(
                  new Error("The second Command did not wait for the first.")
                ),
            })
          );

        yield* commitFirst.open;

        const firstReceipt = yield* Fiber.join(first);
        const secondReceipt = yield* Fiber.join(second);

        expect(secondReceipt.seq).toBeGreaterThan(firstReceipt.seq);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer)),
    { timeout: 15_000 }
  );
});

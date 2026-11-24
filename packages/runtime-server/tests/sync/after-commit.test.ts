import { describe, expect, it } from "@effect/vitest";
import { clientsTable, Database } from "@recount/db";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import { AuthorizationError, Transaction } from "@recount/kernel";
import { Effect, Exit } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("Transaction.afterCommit", () => {
  it.effect("runs hooks only after database writes commit", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const transaction = yield* Transaction;
      const workspace = yield* seedWorkspace();
      const events: Array<string> = [];

      yield* transaction.withTransaction(workspace.id)(
        Effect.gen(function* () {
          yield* transaction.afterCommit(
            Effect.gen(function* () {
              const rows = yield* database.drizzle
                .select()
                .from(clientsTable)
                .execute()
                .pipe(Effect.orDie);

              events.push(`afterCommit:${rows.length}`);
            })
          );

          events.push("insideTransaction");
        })
      );

      expect(events).toStrictEqual(["insideTransaction", "afterCommit:0"]);

      yield* dispatchAs(
        yield* seedUserWithWorkspaceMembership({ workspace, role: "owner" })
      )(CreateClientCommand.make({ name: ClientName.make("Acme") }));

      const rowsAfter = yield* database.drizzle
        .select()
        .from(clientsTable)
        .execute();

      expect(rowsAfter).toHaveLength(1);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "skips hooks when the transaction rolls back on error or defect",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();
        const executed: Array<string> = [];

        const failedExit = yield* Effect.exit(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* transaction.afterCommit(
                Effect.sync(() => {
                  executed.push("onTypedError");
                })
              );

              return yield* new AuthorizationError();
            })
          )
        );

        expect(Exit.isFailure(failedExit)).toBe(true);

        const diedExit = yield* Effect.exit(
          transaction.withTransaction(workspace.id)(
            Effect.gen(function* () {
              yield* transaction.afterCommit(
                Effect.sync(() => {
                  executed.push("onDefect");
                })
              );

              return yield* Effect.die(new Error("boom"));
            })
          )
        );

        expect(Exit.hasDies(diedExit)).toBe(true);
        expect(executed).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "isolates a defect in one hook so the committed result and later hooks still succeed",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();
        const executed: Array<string> = [];

        const result = yield* transaction.withTransaction(workspace.id)(
          Effect.gen(function* () {
            yield* transaction.afterCommit(
              Effect.die(new Error("hook failure"))
            );
            yield* transaction.afterCommit(
              Effect.sync(() => {
                executed.push("secondHook");
              })
            );

            return "committed" as const;
          })
        );

        expect(result).toBe("committed");
        expect(executed).toStrictEqual(["secondHook"]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("dies when called outside a transaction", () =>
    Effect.gen(function* () {
      const transaction = yield* Transaction;

      const exit = yield* Effect.exit(transaction.afterCommit(Effect.void));

      expect(Exit.hasDies(exit)).toBe(true);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

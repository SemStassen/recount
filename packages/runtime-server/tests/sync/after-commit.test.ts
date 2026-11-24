import { describe, expect, it } from "@effect/vitest";
import { generateUuid, Transaction, WorkspaceId } from "@recount/kernel";
import { Effect, Exit } from "effect";

import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("Transaction.afterCommit", () => {
  it.effect(
    "runs once the transaction commits, not after a rollback, and dies outside one",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;

        const withTransaction = transaction.withTransaction(
          WorkspaceId.make(generateUuid())
        );

        const ran: Array<string> = [];

        const record = (label: string) =>
          transaction.afterCommit(
            Effect.sync(() => {
              ran.push(label);
            })
          );

        yield* withTransaction(
          record("committed").pipe(
            Effect.andThen(
              Effect.sync(() => {
                ran.push("before commit");
              })
            )
          )
        );

        const rolledBack = yield* withTransaction(
          record("rolled back").pipe(Effect.andThen(Effect.fail("refused")))
        ).pipe(Effect.exit);

        const outside = yield* record("outside").pipe(Effect.exit);

        expect(ran).toStrictEqual(["before commit", "committed"]);
        expect(Exit.isFailure(rolledBack)).toBe(true);
        expect(Exit.hasDies(outside)).toBe(true);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

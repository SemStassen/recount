import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { assert, describe, it } from "@effect/vitest";
import { Context, DateTime, Effect, Exit, Layer, Ref, Schema } from "effect";
import { SqlClient } from "effect/sql";

import {
  Aggregate,
  Command,
  ConcurrencyConflictError,
  EventStore,
  Projection,
} from "../src/index.ts";
import * as PgEventStore from "../src/postgres.ts";
import { eventStoreContract } from "./event-store-contract.ts";
import {
  Account,
  Balances,
  balanceProjection,
  BALANCE_LIMIT,
  DepositMoney,
  MoneyDeposited,
  OpenAccount,
} from "./fixtures/account.ts";

const BalanceRow = Schema.Struct({ balance: Schema.Int });

const BALANCES_TABLE = "account_balances";

/** A migrated database image, built once; each test loads a fresh copy of it. */
const migratedSnapshot = Effect.runSync(
  Effect.cached(
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      yield* PgEventStore.migrate;

      // The check constraint stands in for any read-model constraint.
      yield* sql`
        create table ${sql(BALANCES_TABLE)} (
          account_id text primary key,
          balance integer not null check (balance <= ${sql.literal(String(BALANCE_LIMIT))})
        )
      `;

      return yield* (yield* PgliteClient.PgliteClient).dumpDataDir("none");
    }).pipe(Effect.orDie, Effect.provide(PgliteClient.layer()))
  )
);

const databaseLayer = Layer.unwrap(
  migratedSnapshot.pipe(
    Effect.map((loadDataDir) => PgliteClient.layer({ loadDataDir }))
  )
).pipe(Layer.orDie);

const balancesLayer = Layer.effect(
  Balances,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;

    return Balances.of({
      add: (accountId, amount) =>
        sql`
          insert into ${sql(BALANCES_TABLE)} (account_id, balance)
          values (${accountId}, ${amount})
          on conflict (account_id) do update
          set balance = ${sql(BALANCES_TABLE)}.balance + excluded.balance
        `.pipe(Effect.asVoid, Effect.orDie),
      get: (accountId) =>
        sql`select balance from ${sql(BALANCES_TABLE)} where account_id = ${accountId}`.pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(BalanceRow))),
          Effect.map((rows) => rows[0]?.balance),
          Effect.orDie
        ),
    });
  })
);

const storeLayer = PgEventStore.layer({
  projections: [balanceProjection],
}).pipe(Layer.provideMerge(balancesLayer), Layer.provideMerge(databaseLayer));

/** How many attempts of a contended deposit find the stream already advanced. */
class Contention extends Context.Service<
  Contention,
  { readonly attempts: Ref.Ref<number>; readonly contendedAttempts: number }
>()("@recount/event-sourcing/tests/Contention") {}

const ContendedDeposit = Command.make("ContendedDeposit", {
  input: Schema.Struct({ streamId: Schema.String }),
  events: [MoneyDeposited],
  rejects: [],
});

/**
 * The account stream with a deposit that first writes the stream's next
 * version itself, as a concurrent writer would. The write shares the
 * attempt's transaction, so it is rolled back with it.
 */
const ContendedAccount = Aggregate.make(Account.name, {
  initial: Account.initial,
  commands: [...Account.commands, ContendedDeposit],
  evolve: Account.evolve,
  decide: {
    ...Account.decide,
    ContendedDeposit: (state, { streamId }) =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        const { attempts, contendedAttempts } = yield* Contention;
        const attempt = yield* Ref.updateAndGet(attempts, (count) => count + 1);

        if (attempt <= contendedAttempts) {
          yield* sql`
            insert into event_sourcing_events
              (stream_type, stream_id, version, event_type, payload, metadata, command_id, recorded_at)
            select stream_type, stream_id, version + 1, event_type, payload, metadata, 'rival', recorded_at
            from event_sourcing_events
            where stream_type = 'Account' and stream_id = ${streamId}
            order by version desc
            limit 1
          `.pipe(Effect.orDie);
        }

        const at = yield* DateTime.now;

        return state.isOpen ? [new MoneyDeposited({ amount: 1, at })] : [];
      }),
  },
});

const contention = (contendedAttempts: number) =>
  Effect.map(Ref.make(0), (attempts) =>
    Contention.of({ attempts, contendedAttempts })
  );

describe("Postgres event store", () => {
  eventStoreContract(storeLayer);

  it.effect("decides again when another writer commits the version first", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = "contended-account";

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: "open",
        input: { owner: "sam" },
      });

      const { attempts, ...rest } = yield* contention(1);

      const receipt = yield* store
        .execute(ContendedAccount, ContendedDeposit, {
          streamId,
          commandId: "deposit",
          input: { streamId },
        })
        .pipe(Effect.provideService(Contention, { attempts, ...rest }));

      assert.strictEqual(yield* Ref.get(attempts), 2);
      assert.strictEqual(receipt.version, 2);
    }).pipe(Effect.provide(storeLayer))
  );

  it.effect("fails with a conflict after three contended attempts", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = "hot-account";

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: "open",
        input: { owner: "sam" },
      });

      const { attempts, ...rest } = yield* contention(3);

      const error = yield* Effect.flip(
        store
          .execute(ContendedAccount, ContendedDeposit, {
            streamId,
            commandId: "deposit",
            input: { streamId },
          })
          .pipe(Effect.provideService(Contention, { attempts, ...rest }))
      );

      assert.deepStrictEqual(
        error,
        new ConcurrencyConflictError({ streamType: "Account", streamId })
      );
      assert.strictEqual(yield* Ref.get(attempts), 3);
    }).pipe(Effect.provide(storeLayer))
  );

  it.effect("joins the caller's transaction", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const store = yield* EventStore;
      const streamId = "rolled-back-account";

      const exit = yield* Effect.exit(
        sql.withTransaction(
          Effect.gen(function* () {
            yield* store.execute(Account, OpenAccount, {
              streamId,
              commandId: "open",
              input: { owner: "sam" },
            });

            return yield* Effect.fail("caller failed" as const);
          })
        )
      );

      assert.isTrue(Exit.isFailure(exit));

      const receipt = yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: "open",
        input: { owner: "sam" },
      });

      assert.isFalse(receipt.isDuplicate);
      assert.strictEqual(receipt.version, 1);
    }).pipe(Effect.provide(storeLayer))
  );

  describe("subscriptions", () => {
    /** Records what an asynchronous projection saw, in order. */
    class Ledger extends Context.Service<
      Ledger,
      Ref.Ref<ReadonlyArray<string>>
    >()("@recount/event-sourcing/tests/Ledger") {}

    const ledgerProjection = Projection.make("Ledger", {
      aggregates: [Account],
      handler: Effect.map(
        Effect.service(Ledger),
        (ledger) =>
          ({ streamId, version, event }) =>
            Ref.update(ledger, (lines) => [
              ...lines,
              `${streamId}@${version} ${event._tag}`,
            ])
      ),
    });

    const at = DateTime.makeUnsafe("2026-10-20T12:00:00Z");

    it.effect(
      "applies committed events in commit order and resumes from its checkpoint",
      () =>
        Effect.gen(function* () {
          const store = yield* EventStore;
          const ledger = yield* Ref.make<ReadonlyArray<string>>([]);

          const catchUp = PgEventStore.catchUp(ledgerProjection, {
            batchSize: 2,
          }).pipe(Effect.provideService(Ledger, ledger));

          for (const streamId of ["a", "b"]) {
            yield* store.execute(Account, OpenAccount, {
              streamId,
              commandId: `open-${streamId}`,
              input: { owner: "sam" },
            });
          }

          yield* store.execute(Account, DepositMoney, {
            streamId: "a",
            commandId: "deposit-a",
            input: { amount: 5, at },
          });

          assert.strictEqual(yield* catchUp, 3);
          assert.strictEqual(yield* catchUp, 0);

          yield* store.execute(Account, DepositMoney, {
            streamId: "b",
            commandId: "deposit-b",
            input: { amount: 7, at },
          });

          assert.strictEqual(yield* catchUp, 1);
          assert.deepStrictEqual(yield* Ref.get(ledger), [
            "a@1 AccountOpened",
            "b@1 AccountOpened",
            "a@2 MoneyDeposited",
            "b@2 MoneyDeposited",
          ]);
        }).pipe(Effect.provide(storeLayer))
    );

    it.effect("keeps its checkpoint when applying an event fails", () =>
      Effect.gen(function* () {
        const store = yield* EventStore;
        const ledger = yield* Ref.make<ReadonlyArray<string>>([]);

        yield* store.execute(Account, OpenAccount, {
          streamId: "a",
          commandId: "open-a",
          input: { owner: "sam" },
        });

        const failing = Projection.make("Ledger", {
          aggregates: [Account],
          handler: Effect.succeed(() => Effect.die(new Error("down"))),
        });

        const exit = yield* Effect.exit(PgEventStore.catchUp(failing));

        assert.isTrue(Exit.hasDies(exit));
        assert.strictEqual(
          yield* PgEventStore.catchUp(ledgerProjection).pipe(
            Effect.provideService(Ledger, ledger)
          ),
          1
        );
      }).pipe(Effect.provide(storeLayer))
    );
  });
});

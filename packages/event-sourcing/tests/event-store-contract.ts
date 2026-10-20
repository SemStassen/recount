import { assert, it } from "@effect/vitest";
import { DateTime, Effect, Exit } from "effect";
import type { Layer } from "effect";

import { EventStore } from "../src/index.ts";
import {
  Account,
  AccountOpened,
  Balances,
  BALANCE_LIMIT,
  DepositMoney,
  InsufficientFundsError,
  MoneyDeposited,
  OpenAccount,
  WithdrawMoney,
} from "./fixtures/account.ts";

const at = DateTime.makeUnsafe("2026-10-20T12:00:00Z");

let sequence = 0;

const nextId = (prefix: string) => {
  sequence += 1;

  return `${prefix}-${sequence}`;
};

/**
 * Behavior every EventStore implementation must provide. `layer` supplies a
 * fresh store whose projections include the balance projection.
 */
export const eventStoreContract = (
  layer: Layer.Layer<EventStore | Balances>
) => {
  it.effect("records an accepted command and returns its receipt", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const accountId = nextId("account");
      const commandId = nextId("command");

      const receipt = yield* store.execute(Account, OpenAccount, {
        streamId: accountId,
        commandId,
        input: { owner: "sam" },
        metadata: { actorId: "user-1" },
      });

      assert.strictEqual(receipt.version, 1);
      assert.isFalse(receipt.isDuplicate);
      assert.deepStrictEqual(receipt.state, { isOpen: true, balance: 0 });
      assert.strictEqual(receipt.events.length, 1);

      const [envelope] = receipt.events;
      assert.deepStrictEqual(
        envelope?.event,
        new AccountOpened({ owner: "sam" })
      );
      assert.strictEqual(envelope?.streamType, "Account");
      assert.strictEqual(envelope?.streamId, accountId);
      assert.strictEqual(envelope?.version, 1);
      assert.strictEqual(envelope?.commandId, commandId);
      assert.deepStrictEqual(envelope?.metadata, { actorId: "user-1" });
    }).pipe(Effect.provide(layer))
  );

  it.effect("decides each command against the events recorded before it", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = nextId("account");

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: nextId("command"),
        input: { owner: "sam" },
      });
      yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId: nextId("command"),
        input: { amount: 100, at },
      });

      const receipt = yield* store.execute(Account, WithdrawMoney, {
        streamId,
        commandId: nextId("command"),
        input: { amount: 30 },
      });

      assert.strictEqual(receipt.version, 3);
      assert.deepStrictEqual(receipt.state, { isOpen: true, balance: 70 });
      assert.strictEqual(yield* (yield* Balances).get(streamId), 70);
    }).pipe(Effect.provide(layer))
  );

  it.effect("records nothing for a rejected command", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = nextId("account");

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: nextId("command"),
        input: { owner: "sam" },
      });

      const rejectedCommandId = nextId("command");

      const rejection = yield* Effect.flip(
        store.execute(Account, WithdrawMoney, {
          streamId,
          commandId: rejectedCommandId,
          input: { amount: 10 },
        })
      );

      assert.deepStrictEqual(
        rejection,
        new InsufficientFundsError({ balance: 0 })
      );

      yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId: nextId("command"),
        input: { amount: 10, at },
      });

      // The rejection left no receipt, so the same command is decided again.
      const retried = yield* store.execute(Account, WithdrawMoney, {
        streamId,
        commandId: rejectedCommandId,
        input: { amount: 10 },
      });

      assert.strictEqual(retried.version, 3);
      assert.isFalse(retried.isDuplicate);
    }).pipe(Effect.provide(layer))
  );

  it.effect("returns the original receipt for a repeated command id", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = nextId("account");
      const commandId = nextId("command");

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: nextId("command"),
        input: { owner: "sam" },
      });

      const original = yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId,
        input: { amount: 50, at },
      });

      yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId: nextId("command"),
        input: { amount: 25, at },
      });

      const repeated = yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId,
        input: { amount: 50, at },
      });

      assert.isTrue(repeated.isDuplicate);
      assert.strictEqual(repeated.version, original.version);
      assert.deepStrictEqual(repeated.state, original.state);
      assert.deepStrictEqual(
        repeated.events.map((envelope) => envelope.event),
        [new MoneyDeposited({ amount: 50, at })]
      );
      assert.strictEqual(yield* (yield* Balances).get(streamId), 75);
    }).pipe(Effect.provide(layer))
  );

  it.effect("keeps a receipt for a command that records no events", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = nextId("account");
      const commandId = nextId("command");

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: nextId("command"),
        input: { owner: "sam" },
      });

      const receipt = yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId,
        input: { amount: 0, at },
      });

      assert.strictEqual(receipt.version, 1);
      assert.deepStrictEqual(receipt.events, []);

      const repeated = yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId,
        input: { amount: 0, at },
      });

      assert.isTrue(repeated.isDuplicate);
      assert.strictEqual(repeated.version, 1);
    }).pipe(Effect.provide(layer))
  );

  it.effect("rolls the events back when a projection fails", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = nextId("account");

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: nextId("command"),
        input: { owner: "sam" },
      });

      const exit = yield* Effect.exit(
        store.execute(Account, DepositMoney, {
          streamId,
          commandId: nextId("command"),
          input: { amount: BALANCE_LIMIT + 1, at },
        })
      );

      assert.isTrue(Exit.hasDies(exit));

      const receipt = yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId: nextId("command"),
        input: { amount: 5, at },
      });

      assert.strictEqual(receipt.version, 2);
      assert.strictEqual(yield* (yield* Balances).get(streamId), 5);
    }).pipe(Effect.provide(layer))
  );

  it.effect("rejects a command id reused for another stream", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const commandId = nextId("command");

      yield* store.execute(Account, OpenAccount, {
        streamId: nextId("account"),
        commandId,
        input: { owner: "sam" },
      });

      const exit = yield* Effect.exit(
        store.execute(Account, OpenAccount, {
          streamId: nextId("account"),
          commandId,
          input: { owner: "sam" },
        })
      );

      assert.isTrue(Exit.hasDies(exit));
    }).pipe(Effect.provide(layer))
  );

  it.effect("reads a stream's events and the state they fold to", () =>
    Effect.gen(function* () {
      const store = yield* EventStore;
      const streamId = nextId("account");

      yield* store.execute(Account, OpenAccount, {
        streamId,
        commandId: nextId("command"),
        input: { owner: "sam" },
      });
      yield* store.execute(Account, DepositMoney, {
        streamId,
        commandId: nextId("command"),
        input: { amount: 40, at },
      });

      const history = yield* store.read(Account, streamId);

      assert.strictEqual(history.version, 2);
      assert.deepStrictEqual(history.state, { isOpen: true, balance: 40 });
      assert.deepStrictEqual(
        history.events.map(({ event }) => event),
        [
          new AccountOpened({ owner: "sam" }),
          new MoneyDeposited({ amount: 40, at }),
        ]
      );

      const empty = yield* store.read(Account, nextId("account"));

      assert.strictEqual(empty.version, 0);
      assert.deepStrictEqual(empty.state, Account.initial);
      assert.deepStrictEqual(empty.events, []);
    }).pipe(Effect.provide(layer))
  );
};

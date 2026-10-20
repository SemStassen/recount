import { Context, Effect, Match, Schema } from "effect";

import { Aggregate, Command, Projection } from "../../src/index.ts";

export class AccountOpened extends Schema.TaggedClass<AccountOpened>()(
  "AccountOpened",
  { owner: Schema.String }
) {}

export class MoneyDeposited extends Schema.TaggedClass<MoneyDeposited>()(
  "MoneyDeposited",
  { amount: Schema.Int, at: Schema.DateTimeUtc }
) {}

export class MoneyWithdrawn extends Schema.TaggedClass<MoneyWithdrawn>()(
  "MoneyWithdrawn",
  { amount: Schema.Int }
) {}

export class AccountNotOpenError extends Schema.TaggedError<AccountNotOpenError>()(
  "AccountNotOpenError",
  {}
) {}

export class AccountAlreadyOpenError extends Schema.TaggedError<AccountAlreadyOpenError>()(
  "AccountAlreadyOpenError",
  {}
) {}

export class InsufficientFundsError extends Schema.TaggedError<InsufficientFundsError>()(
  "InsufficientFundsError",
  { balance: Schema.Int }
) {}

export const OpenAccount = Command.make("OpenAccount", {
  input: Schema.Struct({ owner: Schema.String }),
  events: [AccountOpened],
  rejects: [AccountAlreadyOpenError],
});

export const DepositMoney = Command.make("DepositMoney", {
  input: Schema.Struct({ amount: Schema.Int, at: Schema.DateTimeUtc }),
  events: [MoneyDeposited],
  rejects: [AccountNotOpenError],
});

export const WithdrawMoney = Command.make("WithdrawMoney", {
  input: Schema.Struct({ amount: Schema.Int }),
  events: [MoneyWithdrawn],
  rejects: [AccountNotOpenError, InsufficientFundsError],
});

export const Account = Aggregate.make("Account", {
  initial: { isOpen: false, balance: 0 },
  commands: [OpenAccount, DepositMoney, WithdrawMoney],
  evolve: (state, event) =>
    Match.valueTags(event, {
      AccountOpened: () => ({ ...state, isOpen: true }),
      MoneyDeposited: ({ amount }) => ({
        ...state,
        balance: state.balance + amount,
      }),
      MoneyWithdrawn: ({ amount }) => ({
        ...state,
        balance: state.balance - amount,
      }),
    }),
  decide: {
    OpenAccount: (state, { owner }) =>
      state.isOpen
        ? Effect.fail(new AccountAlreadyOpenError())
        : Effect.succeed([new AccountOpened({ owner })]),
    // A zero deposit is accepted and records nothing.
    DepositMoney: (state, { amount, at }) => {
      if (!state.isOpen) {
        return Effect.fail(new AccountNotOpenError());
      }

      return Effect.succeed(
        amount === 0 ? [] : [new MoneyDeposited({ amount, at })]
      );
    },
    WithdrawMoney: (state, { amount }) => {
      if (!state.isOpen) {
        return Effect.fail(new AccountNotOpenError());
      }

      if (state.balance < amount) {
        return Effect.fail(
          new InsufficientFundsError({ balance: state.balance })
        );
      }

      return Effect.succeed([new MoneyWithdrawn({ amount })]);
    },
  },
});

/** Balances above this break the read model's constraint, which rolls the command back. */
export const BALANCE_LIMIT = 1_000_000;

/** A read model the balance projection writes, implemented per store under test. */
export class Balances extends Context.Service<
  Balances,
  {
    readonly add: (accountId: string, amount: number) => Effect.Effect<void>;
    readonly get: (accountId: string) => Effect.Effect<number | undefined>;
  }
>()("@recount/event-sourcing/tests/Balances") {}

export const balanceProjection = Projection.make("Balances", {
  aggregates: [Account],
  handler: Effect.map(
    Effect.service(Balances),
    (balances) =>
      ({ streamId, event }) =>
        balances.add(
          streamId,
          Match.valueTags(event, {
            AccountOpened: () => 0,
            MoneyDeposited: ({ amount }) => amount,
            MoneyWithdrawn: ({ amount }) => -amount,
          })
        )
  ),
});

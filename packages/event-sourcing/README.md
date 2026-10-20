# Event sourcing

`@recount/event-sourcing` is a small event sourcing library for Effect. The server decides: a command is checked against an aggregate's current state, accepted as events or refused with a typed rejection, and stored atomically with the read models that depend on it. It is kept in-house for now and imports nothing from Recount, so it can be published later under another name.

It combines three references. [Alchemy Domain](https://github.com/alchemy-run/alchemy/tree/main/packages/domain) gives the vocabulary, the command definitions that declare their events and rejections, the stories and the file layout. [CodeForBreakfast's Effect event sourcing](https://github.com/CodeForBreakfast/eventsourcing) gives the split into a store contract with interchangeable Postgres and in-memory stores. [Emmett](https://github.com/event-driven-io/emmett) gives the Postgres layout and commit-order subscriptions. [ADR-0011](../../docs/adr/0011-event-source-workspace-work-on-postgres.md) records why Recount owns this rather than adopting either.

## Vocabulary

- **Event**: a fact, named in the past tense (`MoneyDeposited`). An event is an Effect Schema with a `_tag`, usually a `Schema.TaggedClass`. Its encoded form must be JSON, because it is stored forever.
- **Command**: a definition of one request: its name, an input schema, the events it may record and the rejections it may fail with. It holds no logic, so a client can import it without the decision.
- **Aggregate**: the consistency boundary for one stream of events, identified by a stream id. It lists its commands, has an initial state, an `evolve` function that applies one event, and one decision per command. A decision receives the current state and the command's input and returns the events to record, or fails with a rejection. Decisions may require services, such as the trusted actor, but never write. `evolve` only applies a fact; it never decides. The aggregate's events are the union of its commands' events.
- **Rejection**: any typed failure of `decide`. Nothing is recorded, and the caller receives it unchanged.
- **Receipt**: what an accepted command returns: the stream id, the version it committed at, the events it recorded and the resulting state.
- **Projection**: a read model updated inside the same transaction as the events it consumes. A store's layer requires the services its projections use.

## Usage

```ts
import {
  Aggregate,
  Command,
  EventStore,
  Projection,
} from "@recount/event-sourcing";
import * as PgEventStore from "@recount/event-sourcing/postgres";
import { Effect, Match, Schema } from "effect";

class AccountOpened extends Schema.TaggedClass<AccountOpened>()(
  "AccountOpened",
  { owner: Schema.String }
) {}

class MoneyDeposited extends Schema.TaggedClass<MoneyDeposited>()(
  "MoneyDeposited",
  { amount: Schema.Int }
) {}

class AccountNotOpenError extends Schema.TaggedError<AccountNotOpenError>()(
  "AccountNotOpenError",
  {}
) {}

const OpenAccount = Command.make("OpenAccount", {
  input: Schema.Struct({ owner: Schema.String }),
  events: [AccountOpened],
  rejects: [],
});

const DepositMoney = Command.make("DepositMoney", {
  input: Schema.Struct({ amount: Schema.Int }),
  events: [MoneyDeposited],
  rejects: [AccountNotOpenError],
});

const Account = Aggregate.make("Account", {
  initial: { isOpen: false, balance: 0 },
  commands: [OpenAccount, DepositMoney],
  evolve: (state, event) =>
    Match.valueTags(event, {
      AccountOpened: () => ({ ...state, isOpen: true }),
      MoneyDeposited: ({ amount }) => ({
        ...state,
        balance: state.balance + amount,
      }),
    }),
  decide: {
    OpenAccount: (_state, { owner }) =>
      Effect.succeed([new AccountOpened({ owner })]),
    DepositMoney: (state, { amount }) =>
      state.isOpen
        ? Effect.succeed([new MoneyDeposited({ amount })])
        : Effect.fail(new AccountNotOpenError()),
  },
});

// Resolves its services once, when the store is built.
const balances = Projection.make("Balances", {
  aggregates: [Account],
  handler: Effect.map(
    Effect.service(BalanceTable),
    (table) =>
      ({ streamId, event }) =>
        Match.valueTags(event, {
          AccountOpened: () => table.create(streamId),
          MoneyDeposited: ({ amount }) => table.add(streamId, amount),
        })
  ),
});

const EventStoreLayer = PgEventStore.layer({ projections: [balances] });

const program = Effect.gen(function* () {
  const eventStore = yield* EventStore;

  const receipt = yield* eventStore.execute(Account, DepositMoney, {
    streamId: accountId,
    commandId,
    input: { amount: 100 },
  });

  // Every event of the stream, with the state they fold to.
  const history = yield* eventStore.read(Account, accountId);
});
```

`decide` must have one entry per command, and each entry may return only that command's events and rejections. `Match.valueTags` makes `evolve` and projections fail to compile when an event has no case. The services `execute` requires are those of the one decision it runs.

`execute` loads the stream, folds it with `evolve`, runs the decision, appends the events at the next versions, runs the projections that consume them, and records a receipt, all in one transaction.

### File layout

Following Alchemy, each command lives in its own file next to its events, and the aggregate gathers them. Read models live with the runtime that owns their storage:

```text
domain/src/time-tracking/time-entry/
  start-timer.command.ts       # TimerStarted + StartTimer
  stop-timer.command.ts
  edit-time-entry.command.ts
  time-entry.aggregate.ts      # state, evolve, one decision per command
runtime-server/src/capabilities/time-tracking/
  time-entries.projection.pg.ts
```

### Stories

`@recount/event-sourcing/story` tests a decision without a store:

```ts
const outcome =
  yield *
  Story.given(Account, [new AccountOpened({ owner: "sam" })]).when(
    DepositMoney,
    { amount: 100 }
  );
```

## Guarantees

- **One decision per version.** Appends are checked against the version the decision was made on. If another writer committed first, the command is decided again against the new state, up to three attempts in total, then fails with `ConcurrencyConflictError`.
- **Idempotent commands.** Every command carries a caller-generated `commandId`. A command whose id already has a receipt is not decided again: `execute` returns the original receipt with `isDuplicate: true`. A client can therefore retry after an ambiguous failure, such as a dropped connection. Rejections are not stored, so a retried rejection is decided again.
- **Atomic read models.** Projections run inside the append transaction. A projection that fails rolls back the events, and a committed event has always been projected. Projections can therefore back reference checks, row locks and unique constraints.
- **Nested transactions.** The Postgres store uses `SqlClient.withTransaction`. Inside a caller's transaction it becomes a savepoint, so the caller's rollback includes the events.
- **Infrastructure failures are defects.** SQL errors and undecodable stored events die. The typed channel carries rejections and `ConcurrencyConflictError` only.

## Entry points

| Entry point | Contents |
| --- | --- |
| `@recount/event-sourcing` | `Aggregate`, `Command`, `EventStore`, `Projection`, `Envelope`, `ConcurrencyConflictError` |
| `@recount/event-sourcing/postgres` | `PgEventStore.layer`, `PgEventStore.migrate`, `PgEventStore.catchUp`, `PgEventStore.subscribe` |
| `@recount/event-sourcing/memory` | `MemoryEventStore.layer`, for tests and later the client |
| `@recount/event-sourcing/story` | Given/when/then helpers that run a decision without a store |

Both stores pass one shared contract suite (`tests/event-store-contract.ts`).

## Postgres layout

`PgEventStore.migrate` creates three tables if they don't exist:

- `event_sourcing_events`: one row per event. `position` is a global identity; `transaction_id` (`xid8`) records the writing transaction. `(stream_type, stream_id, version)` is unique; that constraint detects concurrent appends.
- `event_sourcing_command_receipts`: one row per accepted command, pointing at its stream and committed version. The events themselves are found by `command_id`, so a receipt duplicates nothing.
- `event_sourcing_checkpoints`: how far each subscription has read.

An application with its own migration tool copies the same DDL into a migration.

## Subscriptions

Inline projections cover read models that must be consistent with the events. Work that may lag, such as live push, notifications or policies, uses a subscription instead. `PgEventStore.catchUp(projection)` applies every committed event the projection has not seen, in commit order, and returns how many it applied. `PgEventStore.subscribe(projection)` repeats that on an interval.

Commit order is `(transaction_id, position)`, read only below the oldest transaction still running. An event from a transaction that commits late is therefore never skipped. Each batch updates the checkpoint in the same transaction it applies in, under a row lock, so two workers never apply the same batch. A failing handler leaves the checkpoint where it was; the events are applied again on the next run, so handlers must be idempotent.

## Not yet included

Each addition waits for a consumer:

- Snapshots: the first aggregate's streams are short.
- Event upcasting beyond what Schema transformations already provide.
- The client runtime: confirmed state, a queue of pending commands, and replay when the server rejects one.

Run `vp run @recount/event-sourcing#test`.

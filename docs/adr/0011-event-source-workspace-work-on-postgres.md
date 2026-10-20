---
status: accepted
---

# Event-source Workspace work on an owned Postgres store

Date: 2026-10-20.

## Context

Recount stores current rows. Time Entries are edited in place, so the history behind a reported total is lost, and a later client runtime ([ADR-0003](0003-defer-optimistic-runtime-preserve-command-seam.md)) would have no ordered record to synchronize from. Event sourcing keeps that record: every accepted decision is stored as facts, and read models are derived from them.

## Decision

- **Own the store.** Recount builds `@recount/event-sourcing`, a small Effect library with no Recount imports, kept publishable. `recount/import-ownership` limits it to itself and Effect; domain capabilities may import it.
- **The server decides.** A Command is decided against an aggregate's state folded from its stream. Rejections are typed failures and record nothing. Concurrent appends are detected by a unique `(stream_type, stream_id, version)` constraint and decided again, up to three attempts.
- **Idempotency by command id.** Callers supply a stable command id. An accepted command leaves a receipt pointing at its stream and version; a repeated id returns the original result instead of deciding again.
- **Inline projections.** Read models consumed by queries, reference checks, row locks and unique indexes are updated in the append transaction. A failed projection rolls back the events. The store uses `SqlClient.withTransaction`, so it joins the capability's `Transaction` as a savepoint and keeps [ADR-0008](0008-authoritative-capability-operations.md)'s atomic composition.
- **Commit order is recorded now.** Each event stores its writer's `xid8` transaction id beside a global position, so later subscriptions can read in commit order without skipping late commits. It can't be added retroactively.
- **Operations stay the interface.** Capability operations keep their shapes and policy ([ADR-0002](0002-command-side-repositories-and-runtime-owned-reads.md), ADR-0008); event sourcing replaces their repository writes, not their callers.

## Rollout

1. The library: aggregates, commands, projections, Postgres and in-memory stores, stories. Done.
2. Time Tracking on events: one `TimeEntry` aggregate per id, one file per command, and an inline projection into `time_entries`. Existing rows are backfilled as one event each. The one-running-Timer rule is guarded by a partial unique index on the projection. Write RPCs accept an optional command id, and a history RPC shows a Time Entry's changes in the editor. Done.
3. Commit-order subscriptions with checkpoints. Done. Live push to app-ui is next.
4. Other capabilities, where history earns its cost.
5. The client runtime: shared `decide`/`evolve`, confirmed state, a pending command queue, and recompute on rejection. That step supersedes ADR-0003's deferral and must answer its questions first.

## Alternatives

- **Alchemy Domain.** Its vocabulary, stories and receipts shaped the library. It stores streams in Durable Objects, which would move Recount's relational data and transactions off Postgres, and it isn't published as a package.
- **Emmett.** Its Postgres layout confirmed the `xid8` ordering. It is not built on Effect.
- **Effect `eventlog`.** Devices decide and the server only relays: it can't reject one entry, a failing handler blocks the whole batch, and conflicts order by device clock. That suits local-first notes, not authoritative Workspace rules.
- **Existing Effect libraries.** The closest, CodeForBreakfast `eventsourcing`, targets Effect 3 and relies on `LISTEN/NOTIFY`, which Workers and Neon's pooled connections don't support.

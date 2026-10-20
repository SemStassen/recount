import { Effect, Schedule, Schema } from "effect";
import type { Duration } from "effect";
import { SqlClient } from "effect/sql";

import { decodeEvents, resolveProjections } from "../internal/decision.ts";
import type { ResolvedProjection } from "../internal/decision.ts";
import type * as Projection from "../projection.ts";
import { EVENT_COLUMNS, EventRow, toStoredEvent } from "./schema.ts";

const DEFAULT_BATCH_SIZE = 100;

const CheckpointRow = Schema.Struct({
  transaction_id: Schema.String,
  position: Schema.String,
});

const PositionedEventRow = Schema.Struct({
  ...EventRow.fields,
  transaction_id: Schema.String,
  position: Schema.String,
});

const decodeCheckpointRows = Schema.decodeUnknownEffect(
  Schema.Array(CheckpointRow)
);

const decodeEventRows = Schema.decodeUnknownEffect(
  Schema.Array(PositionedEventRow)
);

export interface CatchUpOptions {
  /** Events applied per transaction. */
  readonly batchSize?: number;
}

/**
 * Applies a projection to the events committed since its checkpoint, in
 * commit order, until it is current. Each batch runs in a transaction that
 * also advances the checkpoint, so projections writing to the same database
 * apply each event exactly once. Returns how many events it applied.
 */
export const catchUp = <R>(
  projection: Projection.Any<R>,
  { batchSize = DEFAULT_BATCH_SIZE }: CatchUpOptions = {}
): Effect.Effect<number, never, SqlClient.SqlClient | R> =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const [resolved] = yield* resolveProjections([projection]);

    if (resolved === undefined) {
      return yield* Effect.die(new Error("Unresolved projection"));
    }

    const streamTypes = [...resolved.aggregates.keys()];

    const applyBatch = Effect.gen(function* () {
      yield* sql`
        insert into event_sourcing_checkpoints (name, transaction_id, position, updated_at)
        values (${resolved.name}, '0'::xid8, 0, now())
        on conflict (name) do nothing
      `;

      // The row lock makes concurrent runners of one subscription take turns.
      const [checkpoint] = yield* sql`
        select transaction_id::text as transaction_id, position::text as position
        from event_sourcing_checkpoints
        where name = ${resolved.name}
        for update
      `.pipe(Effect.flatMap(decodeCheckpointRows));

      if (checkpoint === undefined) {
        return yield* Effect.die(
          new Error(`Missing checkpoint for ${resolved.name}`)
        );
      }

      // Events of transactions that may still commit with a smaller id wait
      // until none is running, so a late commit is never skipped.
      const rows = yield* sql`
        select ${sql.literal(EVENT_COLUMNS)},
          transaction_id::text as transaction_id,
          position::text as position
        from event_sourcing_events
        where stream_type in ${sql.in(streamTypes)}
          and (transaction_id, position) > (${checkpoint.transaction_id}::xid8, ${checkpoint.position}::bigint)
          and transaction_id < pg_snapshot_xmin(pg_current_snapshot())
        order by transaction_id, position
        limit ${batchSize}
      `.pipe(Effect.flatMap(decodeEventRows));

      const last = rows.at(-1);

      if (last === undefined) {
        return 0;
      }

      yield* Effect.forEach(rows, (row) => applyRow(resolved, row), {
        discard: true,
      });

      yield* sql`
        update event_sourcing_checkpoints
        set transaction_id = ${last.transaction_id}::xid8,
          position = ${last.position}::bigint,
          updated_at = now()
        where name = ${resolved.name}
      `;

      return rows.length;
    }).pipe(sql.withTransaction, Effect.orDie);

    let applied = 0;
    let batch = batchSize;

    while (batch === batchSize) {
      batch = yield* applyBatch;
      applied += batch;
    }

    return applied;
  }).pipe(Effect.withSpan(`Subscription.catchUp ${projection.name}`));

const applyRow = (
  projection: ResolvedProjection,
  row: typeof PositionedEventRow.Type
) => {
  const aggregate = projection.aggregates.get(row.stream_type);

  if (aggregate === undefined) {
    return Effect.die(
      new Error(`${projection.name} does not consume ${row.stream_type}`)
    );
  }

  return decodeEvents(aggregate, [toStoredEvent(row)]).pipe(
    Effect.flatMap((envelopes) =>
      Effect.forEach(envelopes, projection.apply, { discard: true })
    )
  );
};

/**
 * Keeps a projection current by catching up on an interval. Runs until
 * interrupted. Hosts without long-running processes call `catchUp` instead,
 * for example after a command or on a schedule.
 */
export const subscribe = <R>(
  projection: Projection.Any<R>,
  {
    interval = "1 second",
    ...options
  }: CatchUpOptions & { readonly interval?: Duration.Input } = {}
): Effect.Effect<never, never, SqlClient.SqlClient | R> =>
  catchUp(projection, options).pipe(
    Effect.repeat(Schedule.spaced(interval)),
    Effect.andThen(Effect.never)
  );

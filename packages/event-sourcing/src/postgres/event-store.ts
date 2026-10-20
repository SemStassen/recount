import { DateTime, Effect, Layer, Schema } from "effect";
import { SqlClient, SqlError } from "effect/sql";

import type * as Aggregate from "../aggregate.ts";
import { ConcurrencyConflictError, EventStore } from "../event-store.ts";
import {
  checkReceiptStream,
  decide,
  decodeEvents,
  duplicateReceipt,
  project,
  resolveProjections,
  toHistory,
} from "../internal/decision.ts";
import type { StoredEvent, StoredReceipt } from "../internal/decision.ts";
import type * as Projection from "../projection.ts";
import {
  EVENT_COLUMNS,
  EventRow,
  RECEIPT_KEY,
  ReceiptRow,
  STREAM_VERSION_KEY,
  toStoredEvent,
  toStoredReceipt,
} from "./schema.ts";

/** Attempts per command when another writer commits to the stream first. */
const MAX_ATTEMPTS = 3;

const decodeEventRows = Schema.decodeUnknownEffect(Schema.Array(EventRow));

const decodeReceiptRows = Schema.decodeUnknownEffect(Schema.Array(ReceiptRow));

/** A concurrent writer committed the same stream version or command id first. */
const isConflict = (error: unknown): error is SqlError.SqlError =>
  SqlError.isSqlError(error) &&
  error.reason instanceof SqlError.UniqueViolation &&
  (error.reason.constraint === STREAM_VERSION_KEY ||
    error.reason.constraint === RECEIPT_KEY);

/**
 * An event store on PostgreSQL through Effect SQL. Each command runs in
 * `SqlClient.withTransaction`, which joins a caller's transaction as a
 * savepoint. Requires the tables from `migrate`.
 */
export const layer = <R = never>({
  projections = [],
}: {
  readonly projections?: ReadonlyArray<Projection.Any<R>>;
} = {}): Layer.Layer<EventStore, never, SqlClient.SqlClient | R> =>
  Layer.effect(
    EventStore,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const resolved = yield* resolveProjections(projections);

      const findReceipt = (commandId: string) =>
        sql`
          select command_id, stream_type, stream_id, version
          from event_sourcing_command_receipts
          where command_id = ${commandId}
        `.pipe(
          Effect.flatMap(decodeReceiptRows),
          Effect.map((rows) => rows.map(toStoredReceipt).at(0)),
          Effect.orDie
        );

      const readHistory = <State, Event extends { readonly _tag: string }>(
        aggregate: Aggregate.Definition<State, Event>,
        streamId: string
      ) =>
        sql`
          select ${sql.literal(EVENT_COLUMNS)}
          from event_sourcing_events
          where stream_type = ${aggregate.name} and stream_id = ${streamId}
          order by version
        `.pipe(
          Effect.flatMap(decodeEventRows),
          Effect.orDie,
          Effect.flatMap((rows) =>
            decodeEvents(aggregate, rows.map(toStoredEvent))
          ),
          Effect.map((envelopes) => toHistory(aggregate, streamId, envelopes))
        );

      const insertEvent = (event: StoredEvent) =>
        sql`
          insert into event_sourcing_events
            (${sql.literal(EVENT_COLUMNS)})
          values (
            ${event.streamType},
            ${event.streamId},
            ${event.version},
            ${event.eventType},
            ${JSON.stringify(event.payload)}::jsonb,
            ${JSON.stringify(event.metadata)}::jsonb,
            ${event.commandId},
            ${DateTime.toDateUtc(event.recordedAt)}
          )
        `;

      const insertReceipt = (receipt: StoredReceipt, recordedAt: Date) =>
        sql`
          insert into event_sourcing_command_receipts
            (command_id, stream_type, stream_id, version, recorded_at)
          values (
            ${receipt.commandId},
            ${receipt.streamType},
            ${receipt.streamId},
            ${receipt.version},
            ${recordedAt}
          )
        `;

      return EventStore.of({
        execute: (aggregate, command, options) => {
          const attempt = Effect.gen(function* () {
            const existing = yield* findReceipt(options.commandId);
            const history = yield* readHistory(aggregate, options.streamId);

            if (existing !== undefined) {
              yield* checkReceiptStream(
                existing,
                aggregate.name,
                options.streamId
              );

              return duplicateReceipt(aggregate, existing, history);
            }

            const { receipt, stored } = yield* decide(
              aggregate,
              command,
              options,
              history
            );

            yield* Effect.forEach(stored, (event) => insertEvent(event), {
              discard: true,
            });
            yield* project(resolved, receipt.events);
            yield* insertReceipt(
              {
                commandId: options.commandId,
                streamType: aggregate.name,
                streamId: options.streamId,
                version: receipt.version,
              },
              DateTime.toDateUtc(yield* DateTime.now)
            );

            return receipt;
          }).pipe(sql.withTransaction);

          return attempt.pipe(
            Effect.catchIf(isConflict, () =>
              Effect.fail(
                new ConcurrencyConflictError({
                  streamType: aggregate.name,
                  streamId: options.streamId,
                })
              )
            ),
            Effect.catchIf(SqlError.isSqlError, Effect.die),
            Effect.retry({
              times: MAX_ATTEMPTS - 1,
              while: (error) => error instanceof ConcurrencyConflictError,
            }),
            Effect.withSpan(
              `EventStore.execute ${aggregate.name}.${command.name}`
            )
          );
        },
        read: (aggregate, streamId) =>
          readHistory(aggregate, streamId).pipe(
            Effect.withSpan(`EventStore.read ${aggregate.name}`)
          ),
      });
    })
  );

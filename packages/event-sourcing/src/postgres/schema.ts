import { DateTime, Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";
import type { SqlError } from "effect/sql";

import type { StoredEvent, StoredReceipt } from "../internal/decision.ts";

export const STREAM_VERSION_KEY =
  "event_sourcing_events_stream_type_stream_id_version_key";

export const RECEIPT_KEY = "event_sourcing_command_receipts_pkey";

/**
 * Creates the store's tables if they don't exist. Applications with their own
 * migration tool copy these statements into a migration instead.
 */
export const migrate: Effect.Effect<
  void,
  SqlError.SqlError,
  SqlClient.SqlClient
> = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;

  // `transaction_id` is what lets subscriptions read in commit order; it
  // can't be reconstructed later.
  yield* sql`
    create table if not exists event_sourcing_events (
      position bigint generated always as identity primary key,
      transaction_id xid8 not null default pg_current_xact_id(),
      stream_type text not null,
      stream_id text not null,
      version integer not null,
      event_type text not null,
      payload jsonb not null,
      metadata jsonb not null,
      command_id text not null,
      recorded_at timestamptz not null,
      constraint ${sql(STREAM_VERSION_KEY)} unique (stream_type, stream_id, version)
    )
  `;

  yield* sql`
    create index if not exists event_sourcing_events_command_id_idx
    on event_sourcing_events (command_id)
  `;

  yield* sql`
    create index if not exists event_sourcing_events_transaction_id_position_idx
    on event_sourcing_events (transaction_id, position)
  `;

  yield* sql`
    create table if not exists event_sourcing_command_receipts (
      command_id text not null,
      stream_type text not null,
      stream_id text not null,
      version integer not null,
      recorded_at timestamptz not null,
      constraint ${sql(RECEIPT_KEY)} primary key (command_id)
    )
  `;

  yield* sql`
    create table if not exists event_sourcing_checkpoints (
      name text not null,
      transaction_id xid8 not null,
      position bigint not null,
      updated_at timestamptz not null,
      constraint event_sourcing_checkpoints_pkey primary key (name)
    )
  `;
});

/** The columns every event read selects. */
export const EVENT_COLUMNS =
  "stream_type, stream_id, version, event_type, payload, metadata, command_id, recorded_at";

export const EventRow = Schema.Struct({
  stream_type: Schema.String,
  stream_id: Schema.String,
  version: Schema.Int,
  event_type: Schema.String,
  payload: Schema.Json,
  metadata: Schema.JsonObject,
  command_id: Schema.String,
  recorded_at: Schema.Date,
});

export const ReceiptRow = Schema.Struct({
  command_id: Schema.String,
  stream_type: Schema.String,
  stream_id: Schema.String,
  version: Schema.Int,
});

export const toStoredEvent = (row: typeof EventRow.Type): StoredEvent => ({
  streamType: row.stream_type,
  streamId: row.stream_id,
  version: row.version,
  eventType: row.event_type,
  payload: row.payload,
  metadata: row.metadata,
  commandId: row.command_id,
  recordedAt: DateTime.fromDateUnsafe(row.recorded_at),
});

export const toStoredReceipt = (
  row: typeof ReceiptRow.Type
): StoredReceipt => ({
  commandId: row.command_id,
  streamType: row.stream_type,
  streamId: row.stream_id,
  version: row.version,
});

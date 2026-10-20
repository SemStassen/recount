import { sql } from "drizzle-orm";
import {
  bigint,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

/** A PostgreSQL transaction id; read as text to keep its full 64 bits. */
const xid8 = customType<{ data: string }>({
  dataType: () => "xid8",
});

const recordedAt = () =>
  timestamp("recorded_at", { withTimezone: true }).notNull();

// The layout @recount/event-sourcing/postgres expects, including its
// constraint names, which it uses to detect concurrent writers.

export const eventSourcingEventsTable = pgTable(
  "event_sourcing_events",
  {
    position: bigint("position", { mode: "bigint" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    transactionId: xid8("transaction_id")
      .notNull()
      .default(sql`pg_current_xact_id()`),
    streamType: text("stream_type").notNull(),
    streamId: text("stream_id").notNull(),
    version: integer("version").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    metadata: jsonb("metadata").notNull(),
    commandId: text("command_id").notNull(),
    recordedAt: recordedAt(),
  },
  (table) => [
    // Detects a concurrent append to the same stream version.
    unique("event_sourcing_events_stream_type_stream_id_version_key").on(
      table.streamType,
      table.streamId,
      table.version
    ),
    index("event_sourcing_events_command_id_idx").on(table.commandId),
    // Commit-order reads for subscriptions.
    index("event_sourcing_events_transaction_id_position_idx").on(
      table.transactionId,
      table.position
    ),
  ]
);

export const eventSourcingCommandReceiptsTable = pgTable(
  "event_sourcing_command_receipts",
  {
    commandId: text("command_id").notNull(),
    streamType: text("stream_type").notNull(),
    streamId: text("stream_id").notNull(),
    version: integer("version").notNull(),
    recordedAt: recordedAt(),
  },
  (table) => [
    primaryKey({
      name: "event_sourcing_command_receipts_pkey",
      columns: [table.commandId],
    }),
  ]
);

export const eventSourcingCheckpointsTable = pgTable(
  "event_sourcing_checkpoints",
  {
    name: text("name").notNull(),
    transactionId: xid8("transaction_id").notNull(),
    position: bigint("position", { mode: "bigint" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "event_sourcing_checkpoints_pkey",
      columns: [table.name],
    }),
  ]
);

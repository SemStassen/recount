import { Schema, Struct } from "effect";

import { Client } from "./client.ts";

export const ClientRow = Schema.Struct({
  ...Client.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

/** What an update may change: never the id. */
export const ClientValues = Schema.Struct(
  Struct.pick(ClientRow.fields, ["name", "archivedAt"])
);

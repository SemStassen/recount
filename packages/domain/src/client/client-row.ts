import { Schema } from "effect";

import { Client } from "./client.ts";

export const ClientRow = Schema.Struct({
  ...Client.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

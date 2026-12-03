import { Client } from "@recount/domain/client";
import { Schema } from "effect";

export const ClientRow = Schema.Struct({
  ...Client.fields,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

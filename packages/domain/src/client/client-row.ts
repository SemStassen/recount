import { Schema } from "effect";

import { HourlyRateFromString } from "#billing";

import { Client } from "./client.ts";

export const ClientRow = Schema.Struct({
  ...Client.fields,
  hourlyRate: Schema.NullOr(HourlyRateFromString),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

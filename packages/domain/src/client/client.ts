import { ClientId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import { HourlyRate } from "#billing";

export const ClientName = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ClientName")
);

export type ClientName = typeof ClientName.Type;

export const Client = Schema.Struct({
  id: ClientId,
  name: ClientName,
  hourlyRate: Schema.NullOr(HourlyRate),
  archivedAt: Schema.NullOr(Schema.DateTimeUtc).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type Client = typeof Client.Type;

export const ClientPatch = Schema.Struct({
  name: Schema.optionalKey(Client.fields.name),
  hourlyRate: Schema.optionalKey(Client.fields.hourlyRate),
});

export type ClientPatch = typeof ClientPatch.Type;

export function archiveClient(
  client: Client,
  archivedAt: DateTime.Utc
): Client {
  return Client.make({
    ...client,
    archivedAt: client.archivedAt ?? archivedAt,
  });
}

export function unarchiveClient(client: Client): Client {
  return Client.make({ ...client, archivedAt: null });
}

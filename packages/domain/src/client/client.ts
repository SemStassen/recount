import { ClientId, Instant, Text } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

export const ClientName = Text.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ClientName")
);

export type ClientName = typeof ClientName.Type;

export const Client = Schema.Struct({
  id: ClientId,
  name: ClientName,
  archivedAt: Schema.NullOr(Instant).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type Client = typeof Client.Type;

export const ClientPatch = Schema.Struct({
  name: Schema.optionalKey(Client.fields.name),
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

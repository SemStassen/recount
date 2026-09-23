import { ClientId } from "@recount/kernel";
import { Schema } from "effect";

export const ClientName = Schema.Trimmed.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ClientName")
);

export type ClientName = typeof ClientName;

export const Client = Schema.Struct({
  id: ClientId,
  name: ClientName,
});

export type Client = typeof Client.Type;

export const ClientPatch = Schema.Struct({
  name: Schema.optionalKey(Client.fields.name),
});

export type ClientPatch = typeof ClientPatch.Type;

export function updateClient(client: Client, patch: ClientPatch): Client {
  return Client.make({
    id: client.id,
    name: patch.name ?? client.name,
  });
}

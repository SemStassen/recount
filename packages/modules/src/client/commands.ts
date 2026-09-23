import { generateUUID, ClientId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { Client, ClientPatch } from "./client.ts";

export const CreateClientCommand = Schema.Struct({
  id: ClientId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ClientId.make(generateUUID()))
    )
  ),
  name: Client.fields.name,
});

export type CreateClientCommand = typeof CreateClientCommand.Type;

export const UpdateClientCommand = Schema.Struct({
  id: ClientId,
  patch: ClientPatch,
});

export type UpdateClientCommand = typeof UpdateClientCommand.Type;

export const DeleteClientCommand = Schema.Struct({
  id: ClientId,
});

export type DeleteClientCommand = typeof DeleteClientCommand.Type;

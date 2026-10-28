import { generateUUID, ClientId } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { Client, ClientPatch } from "./client.ts";

export const CreateClientCommand = Schema.Struct({
  id: ClientId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ClientId.make(generateUUID()))
    )
  ),
  name: Client.fields.name,
  hourlyRate: Client.fields.hourlyRate.pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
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

export const ArchiveClientCommand = Schema.Struct({
  id: ClientId,
  archivedAt: Schema.DateTimeUtc.pipe(
    Schema.withConstructorDefault(DateTime.now)
  ),
});

export type ArchiveClientCommand = typeof ArchiveClientCommand.Type;

export const UnarchiveClientCommand = Schema.Struct({ id: ClientId });

export type UnarchiveClientCommand = typeof UnarchiveClientCommand.Type;

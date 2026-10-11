import { UuidGenerator, ClientId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { Client, ClientPatch } from "./client.ts";

export const CreateClientCommand = Schema.Struct({
  id: ClientId.pipe(
    Schema.withConstructorDefault(
      UuidGenerator.use((ids) =>
        ids.next.pipe(Effect.map((id) => ClientId.make(id)))
      )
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

export const ArchiveClientCommand = Schema.Struct({ id: ClientId });

export type ArchiveClientCommand = typeof ArchiveClientCommand.Type;

export const UnarchiveClientCommand = Schema.Struct({ id: ClientId });

export type UnarchiveClientCommand = typeof UnarchiveClientCommand.Type;

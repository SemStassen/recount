import {
  AuthorizationError,
  generateUuid,
  ClientId,
  TaggedCommand,
} from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { ClientInUseError, ClientNotFoundError } from "./client-errors.ts";
import { Client, ClientPatch } from "./client.ts";

export const CreateClientCommand = TaggedCommand(
  "client/CreateClient",
  {
    id: ClientId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => ClientId.make(generateUuid()))
      )
    ),
    name: Client.fields.name,
  },
  { permission: "manageCatalog", rejects: [AuthorizationError] }
);

export type CreateClientCommand = typeof CreateClientCommand.Type;

export const UpdateClientCommand = TaggedCommand(
  "client/UpdateClient",
  {
    id: ClientId,
    patch: ClientPatch,
  },
  {
    permission: "manageCatalog",
    rejects: [AuthorizationError, ClientNotFoundError],
  }
);

export type UpdateClientCommand = typeof UpdateClientCommand.Type;

export const DeleteClientCommand = TaggedCommand(
  "client/DeleteClient",
  {
    id: ClientId,
  },
  {
    permission: "manageCatalog",
    rejects: [AuthorizationError, ClientInUseError, ClientNotFoundError],
  }
);

export type DeleteClientCommand = typeof DeleteClientCommand.Type;

export const ArchiveClientCommand = TaggedCommand(
  "client/ArchiveClient",
  {
    id: ClientId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    permission: "manageCatalog",
    rejects: [AuthorizationError, ClientNotFoundError],
  }
);

export type ArchiveClientCommand = typeof ArchiveClientCommand.Type;

export const UnarchiveClientCommand = TaggedCommand(
  "client/UnarchiveClient",
  {
    id: ClientId,
  },
  {
    permission: "manageCatalog",
    rejects: [AuthorizationError, ClientNotFoundError],
  }
);

export type UnarchiveClientCommand = typeof UnarchiveClientCommand.Type;

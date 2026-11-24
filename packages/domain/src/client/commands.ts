import { ClientId, generateUuid, WorkspaceCommand } from "@recount/kernel";
import { DateTime, Effect, Schema } from "effect";

import { ClientInUseError, ClientNotFoundError } from "./client-errors.ts";
import { Client, ClientPatch } from "./client.ts";

export const CreateClientCommand = WorkspaceCommand(
  "client/CreateClient",
  {
    clientId: ClientId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => ClientId.make(generateUuid()))
      )
    ),
    name: Client.fields.name,
  },
  { access: ["manageClients"], rejects: [] }
);

export type CreateClientCommand = typeof CreateClientCommand.Type;

export const UpdateClientCommand = WorkspaceCommand(
  "client/UpdateClient",
  {
    clientId: ClientId,
    patch: ClientPatch,
  },
  {
    access: ["manageClients"],
    rejects: [ClientNotFoundError],
  }
);

export type UpdateClientCommand = typeof UpdateClientCommand.Type;

export const DeleteClientCommand = WorkspaceCommand(
  "client/DeleteClient",
  {
    clientId: ClientId,
  },
  {
    access: ["manageClients"],
    rejects: [ClientInUseError, ClientNotFoundError],
  }
);

export type DeleteClientCommand = typeof DeleteClientCommand.Type;

export const ArchiveClientCommand = WorkspaceCommand(
  "client/ArchiveClient",
  {
    clientId: ClientId,
    archivedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    access: ["manageClients"],
    rejects: [ClientNotFoundError],
  }
);

export type ArchiveClientCommand = typeof ArchiveClientCommand.Type;

export const UnarchiveClientCommand = WorkspaceCommand(
  "client/UnarchiveClient",
  {
    clientId: ClientId,
  },
  {
    access: ["manageClients"],
    rejects: [ClientNotFoundError],
  }
);

export type UnarchiveClientCommand = typeof UnarchiveClientCommand.Type;

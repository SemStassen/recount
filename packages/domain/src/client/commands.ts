import {
  ClientId,
  generateUuid,
  workspaceMembersWith,
  WorkspaceCommand,
} from "@recount/kernel";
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
  { access: workspaceMembersWith("manageClients"), rejects: [] }
);

export type CreateClientCommand = typeof CreateClientCommand.Type;

export const UpdateClientCommand = WorkspaceCommand(
  "client/UpdateClient",
  {
    clientId: ClientId,
    patch: ClientPatch,
  },
  {
    access: workspaceMembersWith("manageClients"),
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
    access: workspaceMembersWith("manageClients"),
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
    access: workspaceMembersWith("manageClients"),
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
    access: workspaceMembersWith("manageClients"),
    rejects: [ClientNotFoundError],
  }
);

export type UnarchiveClientCommand = typeof UnarchiveClientCommand.Type;

export const clientSyncCommands = [
  CreateClientCommand,
  UpdateClientCommand,
  ArchiveClientCommand,
  UnarchiveClientCommand,
  DeleteClientCommand,
] as const;

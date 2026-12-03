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
  {
    lane: "sync",
    access: workspaceMembersWith("clients:write"),
    rejects: [],
    success: Client,
  }
);

export type CreateClientCommand = typeof CreateClientCommand.Type;

export const UpdateClientCommand = WorkspaceCommand(
  "client/UpdateClient",
  {
    clientId: ClientId,
    patch: ClientPatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("clients:write"),
    rejects: [ClientNotFoundError],
    success: Client,
  }
);

export type UpdateClientCommand = typeof UpdateClientCommand.Type;

export const DeleteClientCommand = WorkspaceCommand(
  "client/DeleteClient",
  {
    clientId: ClientId,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("clients:write"),
    rejects: [ClientInUseError, ClientNotFoundError],
    success: Schema.Void,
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
    lane: "sync",
    access: workspaceMembersWith("clients:write"),
    rejects: [ClientNotFoundError],
    success: Client,
  }
);

export type ArchiveClientCommand = typeof ArchiveClientCommand.Type;

export const UnarchiveClientCommand = WorkspaceCommand(
  "client/UnarchiveClient",
  {
    clientId: ClientId,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("clients:write"),
    rejects: [ClientNotFoundError],
    success: Client,
  }
);

export type UnarchiveClientCommand = typeof UnarchiveClientCommand.Type;

import {
  ArchiveClientCommand,
  Client,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "@recount/domain/client";
import { ClientId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import { Tool } from "effect/ai";

import { ClientQueries } from "#capabilities/client";

import {
  dispatchSyncCommand,
  IdempotencyKeyParameter,
} from "../mcp-command-dispatch.ts";
import {
  makeMcpToolDefinition,
  makeMcpToolDefinitionFromCommand,
  readAnnotations,
  createAnnotations,
  updateAnnotations,
  destructiveAnnotations,
  deletedSuccess,
} from "../mcp-tool-definition.ts";

export const clientTools = {
  list_clients: makeMcpToolDefinition({
    name: "list_clients",
    title: "List Clients",
    description: "List all Clients in the Workspace.",
    permissions: ["client:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: Schema.Struct({ clients: Schema.Array(Client) }),
    run: Effect.fnUntraced(function* () {
      const clientQueries = yield* ClientQueries;
      const clients = yield* clientQueries.list;

      return { clients };
    }),
  }),

  get_client: makeMcpToolDefinition({
    name: "get_client",
    title: "Get Client",
    description: "Get a single Client by its clientId.",
    permissions: ["client:read"],
    annotations: readAnnotations,
    parameters: Schema.Struct({ clientId: ClientId }),
    success: Client,
    run: Effect.fnUntraced(function* ({ clientId }) {
      const clientQueries = yield* ClientQueries;

      return yield* clientQueries.getById(clientId);
    }),
  }),

  create_client: makeMcpToolDefinition({
    name: "create_client",
    title: "Create Client",
    description: "Create a new Client in the Workspace (Admin or Owner).",
    permissions: CreateClientCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: CreateClientCommand.fields.name,
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: CreateClientCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateClientCommand.makeEffect({
        name: params.name,
      }).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        CreateClientCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_client: makeMcpToolDefinitionFromCommand(UpdateClientCommand, {
    name: "update_client",
    title: "Update Client",
    description: "Update fields on an existing Client (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  archive_client: makeMcpToolDefinition({
    name: "archive_client",
    title: "Archive Client",
    description:
      "Archive a Client so no new Projects can be assigned to it (Admin or Owner).",
    permissions: ArchiveClientCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      clientId: ArchiveClientCommand.fields.clientId,
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: ArchiveClientCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* ArchiveClientCommand.makeEffect({
        clientId: params.clientId,
      }).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        ArchiveClientCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  unarchive_client: makeMcpToolDefinitionFromCommand(UnarchiveClientCommand, {
    name: "unarchive_client",
    title: "Unarchive Client",
    description: "Unarchive a previously archived Client (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  delete_client: makeMcpToolDefinitionFromCommand(DeleteClientCommand, {
    name: "delete_client",
    title: "Delete Client",
    description:
      "Permanently delete a Client that has no Projects (Admin or Owner).",
    annotations: destructiveAnnotations,
    mapSuccess: deletedSuccess,
  }),
} as const;

import { Client } from "@recount/domain/client";
import type { WorkspaceId } from "@recount/kernel";
import { Duration, Schema } from "effect";

import { acknowledge, removeById, upsertById } from "./acknowledged-query.ts";
import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const clientsReactivityKeys = workspaceReactivityKeys("clients");

export const listClientsQuery = workspaceQuery("v1/client/list", {
  schema: Schema.Array(Client),
  reactivityKeys: clientsReactivityKeys,
  idleTTL: Duration.seconds(30),
});

export const getClientQuery = workspaceQuery("v1/client/get", {
  schema: Client,
  reactivityKeys: clientsReactivityKeys,
});

const savedClient = {
  schema: Client,
  reactivityKeys: clientsReactivityKeys,
  acknowledge: ({
    workspaceId,
    value,
  }: {
    readonly workspaceId: WorkspaceId;
    readonly value: Client;
  }) => [
    acknowledge(
      listClientsQuery(workspaceId),
      upsertById(value.id, () => value)
    ),
    acknowledge(getClientQuery(workspaceId, { id: value.id }), () => value),
  ],
};

export const createClientMutation = workspaceMutation(
  "v1/client/create",
  savedClient
);

export const updateClientMutation = workspaceMutation(
  "v1/client/update",
  savedClient
);

export const archiveClientMutation = workspaceMutation(
  "v1/client/archive",
  savedClient
);

export const unarchiveClientMutation = workspaceMutation(
  "v1/client/unarchive",
  savedClient
);

export const deleteClientMutation = workspaceMutation("v1/client/delete", {
  schema: Schema.Void,
  reactivityKeys: clientsReactivityKeys,
  acknowledge: ({ workspaceId, payload }) => [
    acknowledge(listClientsQuery(workspaceId), removeById(payload.id)),
  ],
});

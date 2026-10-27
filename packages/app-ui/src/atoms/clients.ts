import { Client } from "@recount/domain/client";
import { Duration, Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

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

export const createClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/create"),
  {
    schema: Client,
    reactivityKeys: clientsReactivityKeys,
  }
);

export const updateClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/update"),
  {
    schema: Client,
    reactivityKeys: clientsReactivityKeys,
  }
);

// A Project is archived while its Client is, so these also change the Project list.
const clientArchiveReactivityKeys = workspaceReactivityKeys(
  "clients",
  "projects"
);

export const archiveClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/archive"),
  {
    schema: Client,
    reactivityKeys: clientArchiveReactivityKeys,
  }
);

export const unarchiveClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/unarchive"),
  { schema: Client, reactivityKeys: clientArchiveReactivityKeys }
);

export const deleteClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/delete"),
  {
    schema: Schema.Void,
    reactivityKeys: clientsReactivityKeys,
  }
);

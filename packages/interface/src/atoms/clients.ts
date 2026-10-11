import { Client } from "@recount/modules/client";
import { Duration, Schema } from "effect";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

export const createClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/create"),
  {
    schema: Client,
  }
);

export const updateClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/update"),
  {
    schema: Client,
  }
);

export const archiveClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/archive"),
  {
    schema: Client,
  }
);

export const unarchiveClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/unarchive"),
  { schema: Client }
);

export const deleteClientMutation = workspaceMutation(
  AppRpcClient.mutation("v1/client/delete"),
  {
    schema: Schema.Void,
  }
);

export const listClientsQuery = workspaceQuery("v1/client/list", {
  schema: Schema.Array(Client),
  idleTTL: Duration.seconds(30),
});

export const getClientQuery = workspaceQuery("v1/client/get", {
  schema: Client,
});

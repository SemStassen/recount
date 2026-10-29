import { Client } from "@recount/domain/client";
import { Duration, Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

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

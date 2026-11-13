import { Client } from "@recount/domain/client";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { routeLoaderIdleTtl } from "./rpc.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const clientsReactivityKeys = workspaceReactivityKeys("clients");

export const listClientsQuery = workspaceQuery("v1/client/list", {
  schema: Schema.Array(Client),
  reactivityKeys: clientsReactivityKeys,
  idleTTL: routeLoaderIdleTtl,
});

export const getClientQuery = workspaceQuery("v1/client/get", {
  schema: Client,
  reactivityKeys: clientsReactivityKeys,
  idleTTL: routeLoaderIdleTtl,
});

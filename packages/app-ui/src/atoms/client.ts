import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const clientsReactivityKeys = workspaceReactivityKeys("clients");

export const listClientsQuery = workspaceQuery("v1/client/list", {
  reactivityKeys: clientsReactivityKeys,
});

export const getClientQuery = workspaceQuery("v1/client/get", {
  reactivityKeys: clientsReactivityKeys,
});

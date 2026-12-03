import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const clientsReactivityKeys = workspaceReactivityKeys("clients");

export const listClientsQuery = workspaceQuery("client/list", {
  reactivityKeys: clientsReactivityKeys,
});

export const getClientQuery = workspaceQuery("client/get", {
  reactivityKeys: clientsReactivityKeys,
});

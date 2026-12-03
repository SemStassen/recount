import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { rpcMutation, rpcQuery } from "./rpc.ts";

export const listWorkspacesQuery = rpcQuery("workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceMutation = rpcMutation("workspace/create", {
  reactivityKeys: workspacesReactivityKeys(),
});

export const setLastActiveWorkspaceMutation = rpcMutation(
  "identity/set-last-active-workspace",
  { reactivityKeys: [] }
);

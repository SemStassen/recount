import { workspacesReactivityKeys } from "./reactivity-keys.ts";
import { userRequest, userQuery } from "./rpc.ts";

export const listWorkspacesQuery = userQuery("workspace/list", {
  reactivityKeys: workspacesReactivityKeys(),
})();

export const createWorkspaceRequest = userRequest("workspace/create", {
  reactivityKeys: workspacesReactivityKeys(),
});

export const setLastActiveWorkspaceRequest = userRequest(
  "identity/set-last-active-workspace"
);

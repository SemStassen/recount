import { noReactivityKeys } from "./reactivity-keys.ts";
import { workspaceRequest } from "./rpc.ts";

// Not queries: a query would keep the typed credentials as its key and call the provider on every refetch.
export const listExternalScopesRequest = workspaceRequest(
  "import/list-external-scopes",
  { reactivityKeys: noReactivityKeys }
);

export const previewImportRequest = workspaceRequest("import/preview", {
  reactivityKeys: noReactivityKeys,
});

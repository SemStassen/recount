import { workspaceMutation } from "./workspace-rpc.ts";

// Requests, not queries: they read a provider with credentials the person just typed, once per
// press. A query would keep those credentials as its cache key and call the provider again on
// every refetch. They change nothing, so they refresh no query.
export const listExternalScopesRequest = workspaceMutation(
  "import/list-external-scopes",
  { reactivityKeys: () => [] }
);

export const previewImportRequest = workspaceMutation("import/preview", {
  reactivityKeys: () => [],
});

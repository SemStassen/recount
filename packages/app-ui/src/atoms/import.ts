import { workspaceMutation } from "./workspace-rpc.ts";

// Not queries: a query would keep the typed credentials as its key and call the provider on every refetch.
export const listExternalScopesRequest = workspaceMutation(
  "import/list-external-scopes",
  { reactivityKeys: () => [] }
);

export const previewImportRequest = workspaceMutation("import/preview", {
  reactivityKeys: () => [],
});

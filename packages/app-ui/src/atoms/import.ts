import { workspaceRequest } from "./rpc.ts";

// Not queries: a query would keep the typed credentials as its key and call the provider on every refetch.
export const listExternalScopesRequest = workspaceRequest(
  "import/list-external-scopes"
);

export const previewImportRequest = workspaceRequest("import/preview");

import { workspaceMutation } from "./workspace-rpc.ts";

// These read from a provider on request and change nothing, so they refresh no query.
export const listExternalScopesMutation = workspaceMutation(
  "import/list-external-scopes",
  { reactivityKeys: () => [] }
);

export const previewImportMutation = workspaceMutation("import/preview", {
  reactivityKeys: () => [],
});

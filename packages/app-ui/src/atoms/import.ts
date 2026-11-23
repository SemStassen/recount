import {
  noReactivityKeys,
  workspaceReactivityKeys,
} from "./reactivity-keys.ts";
import { workspaceMutation } from "./workspace-rpc.ts";

const importedReactivityKeys = workspaceReactivityKeys("clients", "projects");

export const applyIntegrationImportMutation = workspaceMutation(
  "import/apply-integration",
  { reactivityKeys: importedReactivityKeys }
);

export const listExternalScopesMutation = workspaceMutation(
  "import/list-external-scopes",
  { reactivityKeys: noReactivityKeys }
);

export const previewImportMutation = workspaceMutation("import/preview", {
  reactivityKeys: noReactivityKeys,
});

export const applyImportMutation = workspaceMutation("import/apply", {
  reactivityKeys: importedReactivityKeys,
});

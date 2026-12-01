import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: workspaceReactivityKeys("integrations"),
});

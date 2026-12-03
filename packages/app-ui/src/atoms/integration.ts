import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./rpc.ts";

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: workspaceReactivityKeys("integrations"),
});

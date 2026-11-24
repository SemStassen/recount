import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "@recount/domain/integration";

import { commandMutation } from "#sync/command-mutation.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const connectIntegrationMutation = commandMutation(
  ConnectIntegrationCommand
);

export const disconnectIntegrationMutation = commandMutation(
  DisconnectIntegrationCommand
);

export const listIntegrationsQuery = workspaceQuery("integration/list", {
  reactivityKeys: workspaceReactivityKeys("integrations"),
});

import {
  generateUuid,
  IntegrationId,
  workspaceMembersWith,
  WorkspaceCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import {
  LinearCredentials,
  ProviderCredentialsRejectedError,
  ProviderUnavailableError,
} from "#connector";

import { IntegrationNotFoundError } from "./integration-errors.ts";
import { IntegrationSummary } from "./integration-summary.ts";

export const ConnectIntegrationCommand = WorkspaceCommand(
  "integration/ConnectIntegration",
  {
    integrationId: IntegrationId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => IntegrationId.make(generateUuid()))
      )
    ),
    credentials: LinearCredentials,
  },
  {
    lane: "server-only",
    access: workspaceMembersWith("manageIntegrations"),
    rejects: [ProviderCredentialsRejectedError, ProviderUnavailableError],
    success: IntegrationSummary,
  }
);

export type ConnectIntegrationCommand = typeof ConnectIntegrationCommand.Type;

export const DisconnectIntegrationCommand = WorkspaceCommand(
  "integration/DisconnectIntegration",
  { integrationId: IntegrationId },
  {
    lane: "server-only",
    access: workspaceMembersWith("manageIntegrations"),
    rejects: [IntegrationNotFoundError],
    success: Schema.Void,
  }
);

export type DisconnectIntegrationCommand =
  typeof DisconnectIntegrationCommand.Type;

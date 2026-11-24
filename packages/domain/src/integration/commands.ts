import { generateUuid, IntegrationId, WorkspaceCommand } from "@recount/kernel";
import { Effect, Schema } from "effect";

import {
  ProviderCredentialsRejectedError,
  LinearCredentials,
} from "#connector";

import { IntegrationNotFoundError } from "./integration-errors.ts";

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
    access: ["manageIntegrations"],
    rejects: [ProviderCredentialsRejectedError],
  }
);

export type ConnectIntegrationCommand = typeof ConnectIntegrationCommand.Type;

export const DisconnectIntegrationCommand = WorkspaceCommand(
  "integration/DisconnectIntegration",
  { integrationId: IntegrationId },
  {
    access: ["manageIntegrations"],
    rejects: [IntegrationNotFoundError],
  }
);

export type DisconnectIntegrationCommand =
  typeof DisconnectIntegrationCommand.Type;

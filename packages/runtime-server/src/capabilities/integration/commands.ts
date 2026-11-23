import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { IntegrationNotFoundError } from "@recount/domain/integration";
import {
  generateUuid,
  IntegrationId,
  workspaceMembersWith,
  TaggedCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { LinearCredentials } from "#capabilities/connector";

export const ConnectIntegrationCommand = TaggedCommand(
  "integration/ConnectIntegration",
  {
    id: IntegrationId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => IntegrationId.make(generateUuid()))
      )
    ),
    credentials: LinearCredentials,
  },
  {
    access: workspaceMembersWith("manageIntegrations"),
    rejects: [ProviderCredentialsRejectedError],
  }
);

export type ConnectIntegrationCommand = typeof ConnectIntegrationCommand.Type;

export const DisconnectIntegrationCommand = TaggedCommand(
  "integration/DisconnectIntegration",
  { id: IntegrationId },
  {
    access: workspaceMembersWith("manageIntegrations"),
    rejects: [IntegrationNotFoundError],
  }
);

export type DisconnectIntegrationCommand =
  typeof DisconnectIntegrationCommand.Type;

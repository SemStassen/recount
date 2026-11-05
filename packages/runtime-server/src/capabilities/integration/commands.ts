import {
  generateUuid,
  IntegrationId,
  requiresPermission,
  TaggedCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import {
  LinearCredentials,
  ProviderCredentialsRejectedError,
} from "#capabilities/connector";

import { IntegrationNotFoundError } from "./integration-errors.ts";

export const CreateIntegrationCommand = TaggedCommand(
  "integration/CreateIntegration",
  {
    id: IntegrationId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => IntegrationId.make(generateUuid()))
      )
    ),
    credentials: LinearCredentials,
  },
  {
    access: requiresPermission("manageIntegrations"),
    rejects: [ProviderCredentialsRejectedError],
  }
);

export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = TaggedCommand(
  "integration/DeleteIntegration",
  { id: IntegrationId },
  {
    access: requiresPermission("manageIntegrations"),
    rejects: [IntegrationNotFoundError],
  }
);

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

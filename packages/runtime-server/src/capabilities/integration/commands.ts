import {
  generateUuid,
  IntegrationId,
  membersWith,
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
    access: membersWith("manageIntegrations"),
    rejects: [ProviderCredentialsRejectedError],
  }
);

export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = TaggedCommand(
  "integration/DeleteIntegration",
  { id: IntegrationId },
  {
    access: membersWith("manageIntegrations"),
    rejects: [IntegrationNotFoundError],
  }
);

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

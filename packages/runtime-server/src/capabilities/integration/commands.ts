import {
  ProviderCredentialsRejectedError,
  LinearCredentials,
} from "@recount/domain/connector";
import {
  generateUuid,
  IntegrationId,
  workspaceMembersWith,
  TaggedCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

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

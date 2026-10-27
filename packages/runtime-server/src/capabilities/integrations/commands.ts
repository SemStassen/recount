import { IntegrationProvider } from "@recount/domain/integrations";
import { generateUUID, IntegrationId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ApiKeyCredentials } from "./providers/api-key-credentials.ts";

export const CreateIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUUID()))
    )
  ),
  provider: IntegrationProvider,
  credentials: ApiKeyCredentials,
});

export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = Schema.Struct({ id: IntegrationId });

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

export const ImportIntegrationProjectsCommand = Schema.Struct({
  id: IntegrationId,
});

export type ImportIntegrationProjectsCommand =
  typeof ImportIntegrationProjectsCommand.Type;

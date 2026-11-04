import { generateUuid, IntegrationId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { LinearCredentials } from "#capabilities/connections";

export const CreateIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => IntegrationId.make(generateUuid()))
    )
  ),
  credentials: LinearCredentials,
});

export type CreateIntegrationCommand = typeof CreateIntegrationCommand.Type;

export const DeleteIntegrationCommand = Schema.Struct({ id: IntegrationId });

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

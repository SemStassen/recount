import { UuidGenerator, IntegrationId } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { LinearCredentials } from "./providers/linear/linear-credentials.ts";

export const CreateLinearIntegrationCommand = Schema.Struct({
  id: IntegrationId.pipe(
    Schema.withConstructorDefault(
      UuidGenerator.use((ids) =>
        ids.next.pipe(Effect.map((id) => IntegrationId.make(id)))
      )
    )
  ),
  provider: Schema.Literal("linear"),
  credentials: LinearCredentials,
});

export type CreateLinearIntegrationCommand =
  typeof CreateLinearIntegrationCommand.Type;

export const DeleteIntegrationCommand = Schema.Struct({ id: IntegrationId });

export type DeleteIntegrationCommand = typeof DeleteIntegrationCommand.Type;

export const ImportIntegrationProjectsCommand = Schema.Struct({
  id: IntegrationId,
});

export type ImportIntegrationProjectsCommand =
  typeof ImportIntegrationProjectsCommand.Type;

import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

export class IntegrationNotFoundError extends Schema.TaggedError<IntegrationNotFoundError>()(
  "integrations/IntegrationNotFoundError",
  { integrationId: IntegrationId }
) {}

import { IntegrationId } from "@recount/kernel";
import { Schema } from "effect";

export class IntegrationNotFoundError extends Schema.TaggedError<IntegrationNotFoundError>()(
  "integrations/IntegrationNotFoundError",
  { integrationId: IntegrationId }
) {}

/** Stored credentials cannot be decrypted or decoded and must be replaced. */
export class IntegrationCredentialsUnreadableError extends Schema.TaggedError<IntegrationCredentialsUnreadableError>()(
  "integrations/IntegrationCredentialsUnreadableError",
  { integrationId: IntegrationId }
) {}

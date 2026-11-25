import { Schema } from "effect";

import { IntegrationProvider } from "./integration-provider.ts";

export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "connector/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

export class ProviderUnavailableError extends Schema.TaggedError<ProviderUnavailableError>()(
  "connector/ProviderUnavailableError",
  { provider: IntegrationProvider }
) {}

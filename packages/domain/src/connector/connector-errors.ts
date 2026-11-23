import { Schema } from "effect";

import { IntegrationProvider } from "./integration-provider.ts";

export class ProviderCredentialsRejectedError extends Schema.TaggedError<ProviderCredentialsRejectedError>()(
  "connector/ProviderCredentialsRejectedError",
  { provider: IntegrationProvider }
) {}

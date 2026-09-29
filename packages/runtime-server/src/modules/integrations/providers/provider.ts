import type { Effect } from "effect";
import { Schema } from "effect";

import { IntegrationProvider } from "./../integration.ts";

export class ProviderError extends Schema.TaggedError<ProviderError>()(
  "integrations/ProviderError",
  {
    provider: IntegrationProvider,
    cause: Schema.Unknown,
  }
) {}

/** Server-only contract implemented by each external integration provider. */
export interface ProviderShape<Credentials> {
  readonly validateCredentials: (
    credentials: Credentials
  ) => Effect.Effect<void, ProviderError>;
  readonly listProjects: (
    credentials: Credentials
  ) => Effect.Effect<ReadonlyArray<ExternalProject>, ProviderError>;
}

export interface ExternalProject {
  readonly id: string;
  readonly name: string;
  readonly color: string;
}

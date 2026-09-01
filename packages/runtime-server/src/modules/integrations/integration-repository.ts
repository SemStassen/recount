import type { IntegrationId, RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { IntegrationNotFoundError } from "./integration-errors.ts";
import type { Integration } from "./integration.ts";

interface IntegrationRepositoryShape {
  readonly insert: (
    project: Integration
  ) => Effect.Effect<Integration, RepositoryError.Unexpected>;
  readonly update: (
    project: Integration
  ) => Effect.Effect<
    Integration,
    IntegrationNotFoundError | RepositoryError.Unexpected
  >;
  readonly delete: (
    project: Integration
  ) => Effect.Effect<
    void,
    IntegrationNotFoundError | RepositoryError.Unexpected
  >;
  readonly findById: (
    projectId: IntegrationId
  ) => Effect.Effect<Option.Option<Integration>, RepositoryError.Unexpected>;
}

export class IntegrationRepository extends Context.Service<
  IntegrationRepository,
  IntegrationRepositoryShape
>()("@recount/integrations/IntegrationRepository") {}

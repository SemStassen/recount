import { ClientCommandHandlers } from "@recount/modules/client/composition";
import { ProjectCommandHandlers } from "@recount/modules/project/composition";
import { TimeTrackingCommandHandlers } from "@recount/modules/time-tracking/composition";
import { Layer } from "effect";

import { ClientQueries } from "#modules/client";
import { ProjectQueries } from "#modules/project";
import { TimeTrackingQueries } from "#modules/time-tracking";

import { ClientRepositoryLayer } from "./modules/client/client-repository.ts";
import { IntegrationOperations } from "./modules/integrations/integration-operations.ts";
import { IntegrationQueries } from "./modules/integrations/integration-queries.ts";
import { IntegrationRepository } from "./modules/integrations/integration-repository.ts";
import { LinearApiClient } from "./modules/integrations/providers/linear/linear-api-client.ts";
import { LinearProvider } from "./modules/integrations/providers/linear/linear-provider.ts";
import { ProjectRepositoryLayer } from "./modules/project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "./modules/time-tracking/time-entry-repository.ts";

const repositoriesLayer = Layer.mergeAll(
  ClientRepositoryLayer,
  ProjectRepositoryLayer,
  TimeEntryRepositoryLayer
);

const commandsLayer = Layer.mergeAll(
  ClientCommandHandlers.layer,
  ProjectCommandHandlers.layer,
  TimeTrackingCommandHandlers.layer
).pipe(Layer.provideMerge(repositoriesLayer));

const integrationOperationsLayer = IntegrationOperations.layer.pipe(
  Layer.provide(IntegrationRepository.layer),
  Layer.provide(LinearProvider.layer.pipe(Layer.provide(LinearApiClient.layer)))
);

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment; global infrastructure stays outside it.
 */
export const WorkspaceExecutionLayer = Layer.mergeAll(
  integrationOperationsLayer,
  IntegrationQueries.layer,
  ClientQueries.layer,
  ProjectQueries.layer,
  TimeTrackingQueries.layer
).pipe(Layer.provideMerge(commandsLayer));

export type WorkspaceExecutionServices = Layer.Success<
  typeof WorkspaceExecutionLayer
>;

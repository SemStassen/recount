import { ClientCommandHandlers } from "@recount/modules/client";
import { ProjectCommandHandlers } from "@recount/modules/project";
import { TimeTrackingCommandHandlers } from "@recount/modules/time-tracking";
import { Layer } from "effect";

import { ClientQueries, ClientRepositoryLayer } from "#modules/client";
import { ProjectQueries, ProjectRepositoryLayer } from "#modules/project";
import {
  TimeTrackingQueries,
  TimeEntryRepositoryLayer,
} from "#modules/time-tracking";

import { IntegrationOperations } from "./modules/integrations/integration-operations.ts";
import { IntegrationQueries } from "./modules/integrations/integration-queries.ts";
import { IntegrationRepository } from "./modules/integrations/integration-repository.ts";
import { LinearApiClient } from "./modules/integrations/providers/linear/linear-api-client.ts";
import { LinearProvider } from "./modules/integrations/providers/linear/linear-provider.ts";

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

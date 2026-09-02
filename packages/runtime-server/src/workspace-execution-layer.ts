import { ProjectCommands } from "@recount/modules/project";
import { TimeTrackingCommands } from "@recount/modules/time-tracking";
import { Layer } from "effect";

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
import { ProjectOperations } from "./operations/project.ts";
import { TimeTrackingOperations } from "./operations/time-tracking.ts";

const repositoriesLayer = Layer.mergeAll(
  ProjectRepositoryLayer,
  TimeEntryRepositoryLayer
);

const commandsLayer = Layer.mergeAll(
  ProjectCommands.layer,
  TimeTrackingCommands.layer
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
  ProjectOperations.layer,
  ProjectQueries.layer,
  TimeTrackingOperations.layer,
  TimeTrackingQueries.layer
).pipe(Layer.provideMerge(commandsLayer));

export type WorkspaceExecutionServices = Layer.Success<
  typeof WorkspaceExecutionLayer
>;

import { ActivityCommandHandlers } from "@recount/modules/activity/composition";
import { ClientCommandHandlers } from "@recount/modules/client/composition";
import { ProjectOperations } from "@recount/modules/project/composition";
import { TimeTrackingCommandHandlers } from "@recount/modules/time-tracking/composition";
import { Layer } from "effect";

import { ActivityQueries } from "#modules/activity";
import { ClientQueries } from "#modules/client";
import { ProjectQueries } from "#modules/project";
import { TimeTrackingQueries } from "#modules/time-tracking";

import { ActivityRepositoryLayer } from "./modules/activity/activity-repository.ts";
import { ClientRepositoryLayer } from "./modules/client/client-repository.ts";
import { IntegrationOperations } from "./modules/integrations/integration-operations.ts";
import { IntegrationQueries } from "./modules/integrations/integration-queries.ts";
import { IntegrationRepository } from "./modules/integrations/integration-repository.ts";
import { ProjectIntegrationRepository } from "./modules/integrations/project/project-integration-repository.ts";
import { LinearApiClient } from "./modules/integrations/providers/linear/linear-api-client.ts";
import { LinearProvider } from "./modules/integrations/providers/linear/linear-provider.ts";
import { ProjectRepositoryLayer } from "./modules/project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "./modules/time-tracking/time-entry-repository.ts";

const repositoriesLayer = Layer.mergeAll(
  ActivityRepositoryLayer,
  ClientRepositoryLayer,
  ProjectRepositoryLayer,
  TimeEntryRepositoryLayer
);

const operationsLayer = Layer.mergeAll(
  ActivityCommandHandlers.layer,
  ClientCommandHandlers.layer,
  ProjectOperations.layer,
  TimeTrackingCommandHandlers.layer
).pipe(Layer.provide(repositoriesLayer));

const integrationOperationsLayer = IntegrationOperations.layer.pipe(
  Layer.provide(IntegrationRepository.layer),
  Layer.provide(ProjectIntegrationRepository.layer),
  Layer.provide(LinearProvider.layer.pipe(Layer.provide(LinearApiClient.layer)))
);

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment; global infrastructure stays outside it.
 */
export const WorkspaceExecutionLayer = Layer.mergeAll(
  integrationOperationsLayer,
  IntegrationQueries.layer,
  ActivityQueries.layer,
  ClientQueries.layer,
  ProjectQueries.layer,
  TimeTrackingQueries.layer
).pipe(Layer.provideMerge(operationsLayer));

export type WorkspaceExecutionServices = Layer.Success<
  typeof WorkspaceExecutionLayer
>;

import { ActivityOperations } from "@recount/domain/activity";
import { ClientOperations } from "@recount/domain/client";
import { ProjectOperations } from "@recount/domain/project";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { WorkspaceOperations } from "@recount/domain/workspace";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member";
import { Layer } from "effect";

import { ActivityQueries } from "#capabilities/activity";
import { ClientQueries } from "#capabilities/client";
import {
  ImportReader,
  IntegrationOperations,
  IntegrationQueries,
} from "#capabilities/integrations";
import { ProjectQueries } from "#capabilities/project";
import { SupportOperations } from "#capabilities/support";
import { TimeTrackingQueries } from "#capabilities/time-tracking";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "#capabilities/workspace-invitation";
import { WorkspaceMemberQueries } from "#capabilities/workspace-member";
import {
  WorkspaceMemberLookupRepositoryPgLayer,
  WorkspaceMemberRepositoryPgLayer,
} from "#capabilities/workspace-member/adapters";
import {
  WorkspaceLookupRepositoryPgLayer,
  WorkspaceRepositoryPgLayer,
} from "#capabilities/workspace/adapters";

import {
  ActivityLookupRepositoryPgLayer,
  ActivityRepositoryPgLayer,
} from "../capabilities/activity/adapters.ts";
import {
  ClientLookupRepositoryPgLayer,
  ClientRepositoryPgLayer,
} from "../capabilities/client/adapters.ts";
import {
  ClientIntegrationRepository,
  FloatApiClient,
  FloatProvider,
  IntegrationProviders,
  IntegrationRepository,
  ProjectIntegrationRepository,
  LinearApiClient,
  LinearProvider,
} from "../capabilities/integrations/adapters.ts";
import {
  ProjectLookupRepositoryPgLayer,
  ProjectRepositoryPgLayer,
} from "../capabilities/project/adapters.ts";
import { TimeEntryRepositoryPgLayer } from "../capabilities/time-tracking/adapters.ts";
import { WorkspaceInvitationRepository } from "../capabilities/workspace-invitation/adapters.ts";
import { UserExecutionLayer } from "./user-execution-layer.ts";

const repositoriesLayer = Layer.mergeAll(
  ActivityRepositoryPgLayer,
  ActivityLookupRepositoryPgLayer,
  ClientRepositoryPgLayer,
  ClientLookupRepositoryPgLayer,
  ProjectRepositoryPgLayer,
  ProjectLookupRepositoryPgLayer,
  TimeEntryRepositoryPgLayer,
  WorkspaceRepositoryPgLayer,
  WorkspaceMemberRepositoryPgLayer,
  WorkspaceInvitationRepository.layer,
  WorkspaceLookupRepositoryPgLayer,
  WorkspaceMemberLookupRepositoryPgLayer
);

const operationsLayer = Layer.mergeAll(
  ActivityOperations.layer,
  ClientOperations.layer,
  ProjectOperations.layer,
  TimeTrackingOperations.layer,
  WorkspaceOperations.layer,
  WorkspaceMemberOperations.layer,
  WorkspaceInvitationManagementOperations.layer,
  SupportOperations.layer
).pipe(Layer.provide(repositoriesLayer));

const integrationSourcesLayer = Layer.mergeAll(
  ClientIntegrationRepository.layer,
  ProjectIntegrationRepository.layer,
  IntegrationProviders.layer.pipe(
    Layer.provide(
      LinearProvider.layer.pipe(Layer.provide(LinearApiClient.layer))
    ),
    Layer.provide(FloatProvider.layer.pipe(Layer.provide(FloatApiClient.layer)))
  )
);

const integrationsLayer = Layer.mergeAll(
  IntegrationOperations.layer.pipe(Layer.provide(IntegrationRepository.layer)),
  IntegrationQueries.layer
).pipe(
  Layer.provide(ImportReader.layer),
  Layer.provide(ClientLookupRepositoryPgLayer),
  Layer.provide(integrationSourcesLayer)
);

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment. Global infrastructure stays outside it.
 */
export const WorkspaceExecutionLayer = Layer.mergeAll(
  integrationsLayer,
  ActivityQueries.layer,
  ClientQueries.layer,
  ProjectQueries.layer,
  TimeTrackingQueries.layer,
  WorkspaceMemberQueries.layer,
  WorkspaceInvitationManagementQueries.layer
).pipe(
  Layer.provideMerge(operationsLayer),
  Layer.provideMerge(UserExecutionLayer)
);

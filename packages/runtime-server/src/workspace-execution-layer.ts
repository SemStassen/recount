import { ActivityOperations } from "@recount/modules/activity/composition";
import { ClientOperations } from "@recount/modules/client/composition";
import { ProjectOperations } from "@recount/modules/project/composition";
import { TimeTrackingOperations } from "@recount/modules/time-tracking/composition";
import { WorkspaceMemberOperations } from "@recount/modules/workspace-member/composition";
import { WorkspaceOperations } from "@recount/modules/workspace/composition";
import { Layer } from "effect";

import { ActivityQueries } from "#modules/activity";
import { ClientQueries } from "#modules/client";
import { ProjectQueries } from "#modules/project";
import { TimeTrackingQueries } from "#modules/time-tracking";
import { WorkspaceMemberQueries } from "#modules/workspace-member";
import { WorkspaceMemberLookupRepositoryLayer } from "#modules/workspace-member/composition";
import { WorkspaceLookupRepositoryLayer } from "#modules/workspace/composition";

import { ActivityLookupRepositoryLayer } from "./modules/activity/activity-lookup-repository.ts";
import { ActivityRepositoryLayer } from "./modules/activity/activity-repository.ts";
import { ClientLookupRepositoryLayer } from "./modules/client/client-lookup-repository.ts";
import { ClientRepositoryLayer } from "./modules/client/client-repository.ts";
import { IntegrationOperations } from "./modules/integrations/integration-operations.ts";
import { IntegrationQueries } from "./modules/integrations/integration-queries.ts";
import { IntegrationRepository } from "./modules/integrations/integration-repository.ts";
import { ProjectIntegrationRepository } from "./modules/integrations/project/project-integration-repository.ts";
import { LinearApiClient } from "./modules/integrations/providers/linear/linear-api-client.ts";
import { LinearProvider } from "./modules/integrations/providers/linear/linear-provider.ts";
import { ProjectLookupRepositoryLayer } from "./modules/project/project-lookup-repository.ts";
import { ProjectRepositoryLayer } from "./modules/project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "./modules/time-tracking/time-entry-repository.ts";
import { WorkspaceInvitationManagementOperations } from "./modules/workspace-invitation/workspace-invitation-management-operations.ts";
import { WorkspaceInvitationManagementQueries } from "./modules/workspace-invitation/workspace-invitation-management-queries.ts";
import { WorkspaceInvitationRepository } from "./modules/workspace-invitation/workspace-invitation-repository.ts";
import { WorkspaceMemberRepositoryLayer } from "./modules/workspace-member/workspace-member-repository.ts";
import { WorkspaceRepositoryLayer } from "./modules/workspace/workspace-repository.ts";
import { UserExecutionLayer } from "./user-execution-layer.ts";

const repositoriesLayer = Layer.mergeAll(
  ActivityRepositoryLayer,
  ActivityLookupRepositoryLayer,
  ClientRepositoryLayer,
  ClientLookupRepositoryLayer,
  ProjectRepositoryLayer,
  ProjectLookupRepositoryLayer,
  TimeEntryRepositoryLayer,
  WorkspaceRepositoryLayer,
  WorkspaceMemberRepositoryLayer,
  WorkspaceInvitationRepository.layer,
  WorkspaceLookupRepositoryLayer,
  WorkspaceMemberLookupRepositoryLayer
);

const operationsLayer = Layer.mergeAll(
  ActivityOperations.layer,
  ClientOperations.layer,
  ProjectOperations.layer,
  TimeTrackingOperations.layer,
  WorkspaceOperations.layer,
  WorkspaceMemberOperations.layer,
  WorkspaceInvitationManagementOperations.layer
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
  TimeTrackingQueries.layer,
  WorkspaceMemberQueries.layer,
  WorkspaceInvitationManagementQueries.layer
).pipe(
  Layer.provideMerge(operationsLayer),
  Layer.provideMerge(UserExecutionLayer)
);

export type WorkspaceExecutionServices = Layer.Success<
  typeof WorkspaceExecutionLayer
>;

import { ActivityOperations } from "@recount/modules/activity/composition";
import { ClientOperations } from "@recount/modules/client/composition";
import { ProjectOperations } from "@recount/modules/project/composition";
import { TimeTrackingOperations } from "@recount/modules/time-tracking/composition";
import { WorkspaceMemberOperations } from "@recount/modules/workspace-member/composition";
import { WorkspaceOperations } from "@recount/modules/workspace/composition";
import { Layer } from "effect";

import { ActivityQueries } from "#modules/activity";
import { ClientQueries } from "#modules/client";
import {
  IntegrationOperations,
  IntegrationQueries,
} from "#modules/integrations";
import { ProjectQueries } from "#modules/project";
import { TimeTrackingQueries } from "#modules/time-tracking";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "#modules/workspace-invitation";
import { WorkspaceMemberQueries } from "#modules/workspace-member";
import {
  WorkspaceMemberLookupRepositoryLayer,
  WorkspaceMemberRepositoryLayer,
} from "#modules/workspace-member/composition";
import {
  WorkspaceLookupRepositoryLayer,
  WorkspaceRepositoryLayer,
} from "#modules/workspace/composition";

import {
  ActivityLookupRepositoryLayer,
  ActivityRepositoryLayer,
} from "./modules/activity/composition.ts";
import {
  ClientLookupRepositoryLayer,
  ClientRepositoryLayer,
} from "./modules/client/composition.ts";
import {
  IntegrationRepository,
  ProjectIntegrationRepository,
  LinearApiClient,
  LinearProvider,
} from "./modules/integrations/composition.ts";
import {
  ProjectLookupRepositoryLayer,
  ProjectRepositoryLayer,
} from "./modules/project/composition.ts";
import { TimeEntryRepositoryLayer } from "./modules/time-tracking/composition.ts";
import { WorkspaceInvitationRepository } from "./modules/workspace-invitation/composition.ts";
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

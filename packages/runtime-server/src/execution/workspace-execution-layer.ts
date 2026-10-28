import { ActivityOperations } from "@recount/domain/activity";
import { ClientOperations } from "@recount/domain/client";
import { ProjectOperations } from "@recount/domain/project";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { WorkspaceOperations } from "@recount/domain/workspace";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member";
import { Layer } from "effect";

import { ActivityQueries } from "#capabilities/activity";
import { AvatarOperations } from "#capabilities/avatar";
import { ClientQueries } from "#capabilities/client";
import {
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
  workspaceMemberLookupRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
} from "#capabilities/workspace-member/adapters";
import {
  workspaceLookupRepositoryPgLayer,
  workspaceRepositoryPgLayer,
} from "#capabilities/workspace/adapters";

import {
  activityLookupRepositoryPgLayer,
  activityRepositoryPgLayer,
} from "../capabilities/activity/adapters.ts";
import {
  clientLookupRepositoryPgLayer,
  clientRepositoryPgLayer,
} from "../capabilities/client/adapters.ts";
import {
  ClientIntegrationRepository,
  FloatApiClient,
  FloatProvider,
  IntegrationRepository,
  ProjectIntegrationRepository,
  LinearApiClient,
  LinearProvider,
} from "../capabilities/integrations/adapters.ts";
import {
  projectLookupRepositoryPgLayer,
  projectRepositoryPgLayer,
} from "../capabilities/project/adapters.ts";
import { timeEntryRepositoryPgLayer } from "../capabilities/time-tracking/adapters.ts";
import { WorkspaceInvitationRepository } from "../capabilities/workspace-invitation/adapters.ts";
import { userExecutionLayer } from "./user-execution-layer.ts";

const repositoriesLayer = Layer.mergeAll(
  activityRepositoryPgLayer,
  activityLookupRepositoryPgLayer,
  clientRepositoryPgLayer,
  clientLookupRepositoryPgLayer,
  projectRepositoryPgLayer,
  projectLookupRepositoryPgLayer,
  timeEntryRepositoryPgLayer,
  workspaceRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
  WorkspaceInvitationRepository.layer,
  workspaceLookupRepositoryPgLayer,
  workspaceMemberLookupRepositoryPgLayer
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

const integrationOperationsLayer = IntegrationOperations.layer.pipe(
  Layer.provide(IntegrationRepository.layer),
  Layer.provide(ClientIntegrationRepository.layer),
  Layer.provide(ProjectIntegrationRepository.layer),
  Layer.provide(
    LinearProvider.layer.pipe(Layer.provide(LinearApiClient.layer))
  ),
  Layer.provide(FloatProvider.layer.pipe(Layer.provide(FloatApiClient.layer)))
);

const avatarOperationsLayer = AvatarOperations.layer.pipe(
  Layer.provide(WorkspaceMemberQueries.layer),
  Layer.provide(workspaceLookupRepositoryPgLayer)
);

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment. Global infrastructure stays outside it.
 */
export const workspaceExecutionLayer = Layer.mergeAll(
  avatarOperationsLayer,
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
  Layer.provideMerge(userExecutionLayer)
);

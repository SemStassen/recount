import { ActivityOperations } from "@recount/domain/activity";
import { BillingOperations } from "@recount/domain/billing";
import { ClientOperations } from "@recount/domain/client";
import { ProjectOperations } from "@recount/domain/project";
import { SyncCommandOperations } from "@recount/domain/sync";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { WorkspaceOperations } from "@recount/domain/workspace";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member";
import { Layer } from "effect";

import { ActivityQueries } from "#capabilities/activity";
import {
  activityLookupRepositoryPgLayer,
  activityRepositoryPgLayer,
} from "#capabilities/activity/adapters";
import { BillingQueries } from "#capabilities/billing";
import {
  billingSettingsRepositoryPgLayer,
  hourlyRateRepositoryPgLayer,
} from "#capabilities/billing/adapters";
import { ClientQueries } from "#capabilities/client";
import {
  clientLookupRepositoryPgLayer,
  clientRepositoryPgLayer,
} from "#capabilities/client/adapters";
import {
  IntegrationProviders,
  LinkLookupRepository,
  LinkOperations,
} from "#capabilities/connections";
import {
  ClientIntegrationRepository,
  EarlyApiClient,
  EarlyProvider,
  FloatApiClient,
  FloatProvider,
  HarvestApiClient,
  HarvestProvider,
  LinearApiClient,
  LinearProvider,
  ProjectIntegrationRepository,
  TogglApiClient,
  TogglProvider,
} from "#capabilities/connections/adapters";
import { FileOperations } from "#capabilities/file";
import { FileRepository } from "#capabilities/file/adapters";
import {
  ImportOperations,
  ImportQueries,
  ImportReader,
} from "#capabilities/imports";
import { ImportLock } from "#capabilities/imports/adapters";
import {
  IntegrationLookupRepository,
  IntegrationOperations,
  IntegrationQueries,
} from "#capabilities/integrations";
import { IntegrationRepository } from "#capabilities/integrations/adapters";
import { ProjectQueries } from "#capabilities/project";
import {
  projectLookupRepositoryPgLayer,
  projectRepositoryPgLayer,
} from "#capabilities/project/adapters";
import { SupportOperations } from "#capabilities/support";
import { TimeTrackingQueries } from "#capabilities/time-tracking";
import { timeEntryRepositoryPgLayer } from "#capabilities/time-tracking/adapters";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "#capabilities/workspace-invitation";
import { WorkspaceInvitationRepository } from "#capabilities/workspace-invitation/adapters";
import { WorkspaceMemberQueries } from "#capabilities/workspace-member";
import {
  workspaceMemberLookupRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
} from "#capabilities/workspace-member/adapters";
import {
  workspaceLookupRepositoryPgLayer,
  workspaceRepositoryPgLayer,
} from "#capabilities/workspace/adapters";
import { CommandDispatcher } from "#sync";

import { userExecutionLayer } from "./user-execution-layer.ts";

const repositoriesLayer = Layer.mergeAll(
  activityRepositoryPgLayer,
  activityLookupRepositoryPgLayer,
  billingSettingsRepositoryPgLayer,
  hourlyRateRepositoryPgLayer,
  clientRepositoryPgLayer,
  clientLookupRepositoryPgLayer,
  FileRepository.layer,
  projectRepositoryPgLayer,
  projectLookupRepositoryPgLayer,
  timeEntryRepositoryPgLayer,
  workspaceRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
  WorkspaceInvitationRepository.layer,
  workspaceLookupRepositoryPgLayer,
  workspaceMemberLookupRepositoryPgLayer
);

// Only the dispatcher reaches the Operations of synced data, so every change to it is in the
// Command Log.
const syncLayer = CommandDispatcher.layer.pipe(
  Layer.provide(
    SyncCommandOperations.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          ActivityOperations.layer,
          BillingOperations.layer,
          ClientOperations.layer,
          ProjectOperations.layer,
          TimeTrackingOperations.layer,
          WorkspaceOperations.layer,
          WorkspaceMemberOperations.layer
        )
      )
    )
  ),
  Layer.provide(repositoriesLayer)
);

const serverOnlyOperationsLayer = Layer.mergeAll(
  WorkspaceInvitationManagementOperations.layer,
  SupportOperations.layer,
  FileOperations.layer
).pipe(Layer.provide(repositoriesLayer));

const connectionsLayer = IntegrationProviders.layer.pipe(
  Layer.provide(
    LinearProvider.layer.pipe(Layer.provide(LinearApiClient.layer))
  ),
  Layer.provide(FloatProvider.layer.pipe(Layer.provide(FloatApiClient.layer))),
  Layer.provide(EarlyProvider.layer.pipe(Layer.provide(EarlyApiClient.layer))),
  Layer.provide(TogglProvider.layer.pipe(Layer.provide(TogglApiClient.layer))),
  Layer.provide(
    HarvestProvider.layer.pipe(Layer.provide(HarvestApiClient.layer))
  )
);

const integrationsLayer = Layer.mergeAll(
  IntegrationOperations.layer.pipe(Layer.provide(IntegrationRepository.layer)),
  IntegrationQueries.layer
).pipe(Layer.provide(connectionsLayer));

const importsLayer = Layer.mergeAll(
  ImportOperations.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        IntegrationLookupRepository.layer,
        ImportLock.layer,
        LinkLookupRepository.layer,
        LinkOperations.layer.pipe(
          Layer.provide(
            Layer.mergeAll(
              ClientIntegrationRepository.layer,
              ProjectIntegrationRepository.layer
            )
          )
        )
      )
    )
  ),
  ImportQueries.layer
).pipe(
  Layer.provide(ImportReader.layer),
  Layer.provide(syncLayer),
  Layer.provide(clientLookupRepositoryPgLayer),
  Layer.provide(connectionsLayer)
);

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment. Global infrastructure stays outside it.
 */
export const workspaceExecutionLayer = Layer.mergeAll(
  importsLayer,
  integrationsLayer,
  syncLayer,
  ActivityQueries.layer,
  BillingQueries.layer,
  ClientQueries.layer,
  ProjectQueries.layer,
  TimeTrackingQueries.layer,
  WorkspaceMemberQueries.layer,
  WorkspaceInvitationManagementQueries.layer
).pipe(
  Layer.provideMerge(serverOnlyOperationsLayer),
  Layer.provideMerge(userExecutionLayer)
);

import { Database, DatabaseScope } from "@recount/db";
import { ActivityOperations } from "@recount/domain/activity";
import { BillingOperations } from "@recount/domain/billing";
import { ClientOperations } from "@recount/domain/client";
import { ProjectOperations } from "@recount/domain/project";
import { SyncCommandOperations } from "@recount/domain/sync";
import { TimeTrackingOperations } from "@recount/domain/time-tracking";
import { WorkspaceOperations } from "@recount/domain/workspace";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import { Effect, Layer } from "effect";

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
  Connectors,
  LinkLookupRepository,
  LinkOperations,
} from "#capabilities/connector";
import {
  ClientLinkRepository,
  EarlyApiClient,
  EarlyConnector,
  FloatApiClient,
  FloatConnector,
  HarvestApiClient,
  HarvestConnector,
  LinearApiClient,
  LinearConnector,
  ProjectLinkRepository,
  TogglApiClient,
  TogglConnector,
} from "#capabilities/connector/adapters";
import { FileOperations } from "#capabilities/file";
import { FileRepository } from "#capabilities/file/adapters";
import {
  ImportOperations,
  ImportQueries,
  ImportReader,
} from "#capabilities/import";
import { ImportLock } from "#capabilities/import/adapters";
import {
  IntegrationLookupRepository,
  IntegrationOperations,
  IntegrationQueries,
} from "#capabilities/integration";
import { IntegrationRepository } from "#capabilities/integration/adapters";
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

const connectorLayer = Connectors.layer.pipe(
  Layer.provide(
    LinearConnector.layer.pipe(Layer.provide(LinearApiClient.layer))
  ),
  Layer.provide(FloatConnector.layer.pipe(Layer.provide(FloatApiClient.layer))),
  Layer.provide(EarlyConnector.layer.pipe(Layer.provide(EarlyApiClient.layer))),
  Layer.provide(TogglConnector.layer.pipe(Layer.provide(TogglApiClient.layer))),
  Layer.provide(
    HarvestConnector.layer.pipe(Layer.provide(HarvestApiClient.layer))
  )
);

const integrationsLayer = Layer.mergeAll(
  IntegrationOperations.layer.pipe(Layer.provide(IntegrationRepository.layer)),
  IntegrationQueries.layer
).pipe(Layer.provide(connectorLayer));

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
              ClientLinkRepository.layer,
              ProjectLinkRepository.layer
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
  Layer.provide(connectorLayer)
);

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment. Its statements run in the actor's
 * Workspace scope. Global infrastructure stays outside it.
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
  Layer.provideMerge(userExecutionLayer),
  // Merged, so that anything else in the request also reads in its Workspace.
  Layer.provideMerge(
    Database.scopedLayer(
      Effect.gen(function* () {
        const workspaceActor = yield* WorkspaceActor;

        return DatabaseScope.cases.Workspace.make({
          workspaceId: workspaceActor.workspaceId,
        });
      })
    )
  )
);

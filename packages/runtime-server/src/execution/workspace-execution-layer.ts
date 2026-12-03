import { ActivitySyncOperations } from "@recount/domain/activity/operations";
import { BillingSyncOperations } from "@recount/domain/billing/operations";
import { BudgetSyncOperations } from "@recount/domain/budget/operations";
import { ClientSyncOperations } from "@recount/domain/client/operations";
import { SyncCommandOperations } from "@recount/domain/command/operations";
import { ProjectSyncOperations } from "@recount/domain/project/operations";
import { SpendSyncOperations } from "@recount/domain/spend/operations";
import { TimeEntrySyncOperations } from "@recount/domain/time-entry/operations";
import { WorkspaceMemberSyncOperations } from "@recount/domain/workspace-member/operations";
import { WorkspaceSyncOperations } from "@recount/domain/workspace/operations";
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
import { BudgetQueries } from "#capabilities/budget";
import { projectBudgetRepositoryPgLayer } from "#capabilities/budget/adapters";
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
  LinearConnector,
  ProjectLinkRepository,
  TogglApiClient,
  TogglConnector,
} from "#capabilities/connector/adapters";
import { FileServerOnlyOperations } from "#capabilities/file";
import { FileRepository } from "#capabilities/file/adapters";
import {
  ImportQueries,
  ImportReader,
  ImportServerOnlyOperations,
} from "#capabilities/import";
import {
  IntegrationLookupRepository,
  IntegrationQueries,
  IntegrationServerOnlyOperations,
} from "#capabilities/integration";
import { IntegrationRepository } from "#capabilities/integration/adapters";
import { ProjectQueries } from "#capabilities/project";
import {
  projectLookupRepositoryPgLayer,
  projectRepositoryPgLayer,
} from "#capabilities/project/adapters";
import { SpendQueries } from "#capabilities/spend";
import { spendRepositoryPgLayer } from "#capabilities/spend/adapters";
import { SupportOperations } from "#capabilities/support";
import { TimeEntryQueries } from "#capabilities/time-entry";
import { timeEntryRepositoryPgLayer } from "#capabilities/time-entry/adapters";
import {
  WorkspaceInvitationManagementQueries,
  WorkspaceInvitationServerOnlyOperations,
} from "#capabilities/workspace-invitation";
import { WorkspaceInvitationRepository } from "#capabilities/workspace-invitation/adapters";
import {
  WorkspaceMemberQueries,
  WorkspaceMemberServerOnlyOperations,
} from "#capabilities/workspace-member";
import {
  workspaceMemberLookupRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
} from "#capabilities/workspace-member/adapters";
import {
  workspaceLookupRepositoryPgLayer,
  workspaceRepositoryPgLayer,
} from "#capabilities/workspace/adapters";
import { IdempotentResponses, WorkspaceCommandDispatcher } from "#command";
import { WorkspaceTransaction } from "#workspace-transaction";

const repositoriesLayer = Layer.mergeAll(
  activityRepositoryPgLayer,
  activityLookupRepositoryPgLayer,
  billingSettingsRepositoryPgLayer,
  hourlyRateRepositoryPgLayer,
  projectBudgetRepositoryPgLayer,
  clientRepositoryPgLayer,
  clientLookupRepositoryPgLayer,
  FileRepository.layer,
  projectRepositoryPgLayer,
  projectLookupRepositoryPgLayer,
  spendRepositoryPgLayer,
  timeEntryRepositoryPgLayer,
  workspaceRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
  WorkspaceInvitationRepository.layer,
  workspaceLookupRepositoryPgLayer,
  workspaceMemberLookupRepositoryPgLayer
);

const syncCommandOperationsLayer = SyncCommandOperations.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      ActivitySyncOperations.layer,
      BillingSyncOperations.layer,
      BudgetSyncOperations.layer,
      ClientSyncOperations.layer,
      ProjectSyncOperations.layer,
      SpendSyncOperations.layer,
      TimeEntrySyncOperations.layer,
      WorkspaceSyncOperations.layer,
      WorkspaceMemberSyncOperations.layer
    )
  )
);

const connectorLayer = Connectors.layer.pipe(
  Layer.provide(LinearConnector.layer),
  Layer.provide(FloatConnector.layer.pipe(Layer.provide(FloatApiClient.layer))),
  Layer.provide(EarlyConnector.layer.pipe(Layer.provide(EarlyApiClient.layer))),
  Layer.provide(TogglConnector.layer.pipe(Layer.provide(TogglApiClient.layer))),
  Layer.provide(
    HarvestConnector.layer.pipe(Layer.provide(HarvestApiClient.layer))
  )
);

// Built once per server instance, outside per-request workspace execution.
export const statelessCapabilitiesLayer = Layer.mergeAll(
  connectorLayer,
  ImportReader.layer.pipe(Layer.provide(connectorLayer))
);

const serverOnlyOperationsLayer = Layer.mergeAll(
  WorkspaceMemberServerOnlyOperations.layer,
  WorkspaceInvitationServerOnlyOperations.layer,
  FileServerOnlyOperations.layer,
  IntegrationServerOnlyOperations.layer.pipe(
    Layer.provide(IntegrationRepository.layer)
  ),
  ImportServerOnlyOperations.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        IntegrationLookupRepository.layer,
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
  )
);

// Only WorkspaceCommandDispatcher reaches the Sync and Server-only Operations, so every Workspace Command runs through it and stores its idempotent response.
const commandLayer = WorkspaceCommandDispatcher.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      IdempotentResponses.layer,
      WorkspaceTransaction.layer,
      syncCommandOperationsLayer,
      serverOnlyOperationsLayer
    )
  ),
  Layer.provide(repositoriesLayer)
);

export const workspaceExecutionLayer = Layer.mergeAll(
  commandLayer,
  SupportOperations.layer.pipe(
    Layer.provide(workspaceMemberLookupRepositoryPgLayer)
  ),
  ImportQueries.layer,
  IntegrationQueries.layer,
  ActivityQueries.layer,
  BudgetQueries.layer,
  ClientQueries.layer,
  ProjectQueries.layer,
  SpendQueries.layer,
  TimeEntryQueries.layer,
  WorkspaceMemberQueries.layer,
  WorkspaceInvitationManagementQueries.layer
).pipe(Layer.provideMerge(BillingQueries.layer));

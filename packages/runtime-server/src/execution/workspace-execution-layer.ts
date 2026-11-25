import { ActivityOperations } from "@recount/domain/activity/operations";
import { BillingOperations } from "@recount/domain/billing/operations";
import { BudgetOperations } from "@recount/domain/budget/operations";
import { ClientOperations } from "@recount/domain/client/operations";
import { ProjectOperations } from "@recount/domain/project/operations";
import { SpendOperations } from "@recount/domain/spend/operations";
import { SyncCommandOperations } from "@recount/domain/sync/operations";
import { TimeEntryOperations } from "@recount/domain/time-entry/operations";
import { WorkspaceMemberOperations } from "@recount/domain/workspace-member/operations";
import { WorkspaceOperations } from "@recount/domain/workspace/operations";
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
import { FileOperations } from "#capabilities/file";
import { FileRepository } from "#capabilities/file/adapters";
import {
  ImportOperations,
  ImportQueries,
  ImportReader,
} from "#capabilities/import";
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
import { SpendQueries } from "#capabilities/spend";
import { spendRepositoryPgLayer } from "#capabilities/spend/adapters";
import { SupportOperations } from "#capabilities/support";
import { TimeEntryQueries } from "#capabilities/time-entry";
import { timeEntryRepositoryPgLayer } from "#capabilities/time-entry/adapters";
import {
  WorkspaceInvitationManagementOperations,
  WorkspaceInvitationManagementQueries,
} from "#capabilities/workspace-invitation";
import { WorkspaceInvitationRepository } from "#capabilities/workspace-invitation/adapters";
import {
  WorkspaceMemberManagementOperations,
  WorkspaceMemberQueries,
} from "#capabilities/workspace-member";
import {
  workspaceMemberLookupRepositoryPgLayer,
  workspaceMemberRepositoryPgLayer,
} from "#capabilities/workspace-member/adapters";
import {
  workspaceLookupRepositoryPgLayer,
  workspaceRepositoryPgLayer,
} from "#capabilities/workspace/adapters";
import { CommandDispatcher, CommandLog, NestedCommandDispatcher } from "#sync";
import { WorkspaceTransaction } from "#workspace-transaction";

import { userExecutionLayer } from "./user-execution-layer.ts";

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

// Only the dispatchers reach SyncCommandOperations, so every Sync Command is in the Command Log.
const syncLayer = Layer.mergeAll(
  CommandDispatcher.layer,
  NestedCommandDispatcher.layer
).pipe(
  Layer.provide(
    Layer.mergeAll(
      CommandLog.layer,
      WorkspaceTransaction.layer,
      SyncCommandOperations.layer.pipe(
        Layer.provide(
          Layer.mergeAll(
            ActivityOperations.layer,
            BillingOperations.layer,
            BudgetOperations.layer,
            ClientOperations.layer,
            ProjectOperations.layer,
            SpendOperations.layer,
            TimeEntryOperations.layer,
            WorkspaceOperations.layer,
            WorkspaceMemberOperations.layer
          )
        )
      )
    )
  ),
  Layer.provide(repositoriesLayer)
);

const serverOnlyOperationsLayer = Layer.mergeAll(
  WorkspaceInvitationManagementOperations.layer,
  WorkspaceMemberManagementOperations.layer,
  SupportOperations.layer,
  FileOperations.layer
).pipe(
  Layer.provide(repositoriesLayer),
  Layer.provide(WorkspaceTransaction.layer)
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

const integrationsLayer = Layer.mergeAll(
  IntegrationOperations.layer.pipe(
    Layer.provide(IntegrationRepository.layer),
    Layer.provide(WorkspaceTransaction.layer)
  ),
  IntegrationQueries.layer
).pipe(Layer.provide(connectorLayer));

const importsLayer = Layer.mergeAll(
  ImportOperations.layer.pipe(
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
 * WorkspaceActor from the environment. Global infrastructure stays outside it.
 */
export const workspaceExecutionLayer = Layer.mergeAll(
  importsLayer,
  integrationsLayer,
  syncLayer,
  ActivityQueries.layer,
  BudgetQueries.layer,
  ClientQueries.layer,
  ProjectQueries.layer,
  SpendQueries.layer,
  TimeEntryQueries.layer,
  WorkspaceMemberQueries.layer,
  WorkspaceInvitationManagementQueries.layer
).pipe(
  Layer.provideMerge(BillingQueries.layer),
  Layer.provideMerge(serverOnlyOperationsLayer),
  Layer.provideMerge(userExecutionLayer)
);

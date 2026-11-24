import { ActivityOperations } from "@recount/domain/activity";
import { BillingOperations } from "@recount/domain/billing";
import { BudgetOperations } from "@recount/domain/budget";
import { ClientOperations } from "@recount/domain/client";
import { LinkOperations } from "@recount/domain/connector";
import { ProjectOperations } from "@recount/domain/project";
import { SpendOperations } from "@recount/domain/spend";
import { SyncCommandOperations } from "@recount/domain/sync";
import { TimeEntryOperations } from "@recount/domain/time-entry";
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
import { BudgetQueries } from "#capabilities/budget";
import { projectBudgetRepositoryPgLayer } from "#capabilities/budget/adapters";
import { ClientQueries } from "#capabilities/client";
import {
  clientLookupRepositoryPgLayer,
  clientRepositoryPgLayer,
} from "#capabilities/client/adapters";
import { Connectors, LinkLookupRepository } from "#capabilities/connector";
import {
  clientLinkRepositoryPgLayer,
  EarlyApiClient,
  EarlyConnector,
  FloatApiClient,
  FloatConnector,
  HarvestApiClient,
  HarvestConnector,
  LinearConnector,
  projectLinkRepositoryPgLayer,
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
import { CommandLog, NestedDispatch } from "#command-log";
import { CommandDispatcher, CommandOperations } from "#sync";

import { userExecutionLayer } from "./user-execution-layer.ts";

const repositoriesLayer = Layer.mergeAll(
  activityRepositoryPgLayer,
  activityLookupRepositoryPgLayer,
  billingSettingsRepositoryPgLayer,
  hourlyRateRepositoryPgLayer,
  projectBudgetRepositoryPgLayer,
  clientRepositoryPgLayer,
  clientLookupRepositoryPgLayer,
  clientLinkRepositoryPgLayer,
  projectLinkRepositoryPgLayer,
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

const connectorLayer = Connectors.layer.pipe(
  Layer.provide(LinearConnector.layer),
  Layer.provide(FloatConnector.layer.pipe(Layer.provide(FloatApiClient.layer))),
  Layer.provide(EarlyConnector.layer.pipe(Layer.provide(EarlyApiClient.layer))),
  Layer.provide(TogglConnector.layer.pipe(Layer.provide(TogglApiClient.layer))),
  Layer.provide(
    HarvestConnector.layer.pipe(Layer.provide(HarvestApiClient.layer))
  )
);

const syncCommandOperationsLayer = SyncCommandOperations.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      ActivityOperations.layer,
      BillingOperations.layer,
      LinkOperations.layer,
      BudgetOperations.layer,
      ClientOperations.layer,
      ProjectOperations.layer,
      SpendOperations.layer,
      TimeEntryOperations.layer,
      WorkspaceOperations.layer,
      WorkspaceMemberOperations.layer
    )
  )
);

const importOperationsLayer = ImportOperations.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      IntegrationLookupRepository.layer,
      LinkLookupRepository.layer,
      NestedDispatch.layer.pipe(Layer.provide(syncCommandOperationsLayer))
    )
  )
);

// Only the dispatcher reaches the Operations, so every change to Workspace data is in the
// Command Log.
const commandDispatcherLayer = CommandDispatcher.layer.pipe(
  Layer.provide(
    CommandOperations.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          syncCommandOperationsLayer,
          importOperationsLayer,
          FileOperations.layer,
          IntegrationOperations.layer.pipe(
            Layer.provide(IntegrationRepository.layer)
          ),
          SupportOperations.layer,
          WorkspaceInvitationManagementOperations.layer,
          WorkspaceMemberManagementOperations.layer
        )
      )
    )
  ),
  Layer.provide(CommandLog.layer),
  Layer.provide(ImportReader.layer),
  Layer.provide(connectorLayer),
  Layer.provide(repositoriesLayer)
);

const queriesLayer = Layer.mergeAll(
  ActivityQueries.layer,
  BudgetQueries.layer,
  ClientQueries.layer,
  ImportQueries.layer.pipe(Layer.provide(ImportReader.layer)),
  IntegrationQueries.layer,
  ProjectQueries.layer,
  SpendQueries.layer,
  TimeEntryQueries.layer,
  WorkspaceMemberQueries.layer,
  WorkspaceInvitationManagementQueries.layer
).pipe(Layer.provide(connectorLayer), Layer.provide(repositoriesLayer));

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment. Global infrastructure stays outside it.
 */
export const workspaceExecutionLayer = Layer.mergeAll(
  commandDispatcherLayer,
  queriesLayer
).pipe(
  Layer.provideMerge(BillingQueries.layer),
  Layer.provideMerge(userExecutionLayer)
);

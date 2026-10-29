import { UserPreferencesOperations } from "@recount/domain/identity";
import { Layer } from "effect";

import { BillingSettingsCreationOperations } from "#capabilities/billing";
import { BillingSettingsCreationRepository } from "#capabilities/billing/adapters";
import {
  SessionOperations,
  UserPreferencesQueries,
} from "#capabilities/identity";
import {
  SessionRepository,
  userPreferencesRepositoryPgLayer,
} from "#capabilities/identity/adapters";
import {
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "#capabilities/workspace";
import { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";
import {
  workspaceMemberLookupRepositoryPgLayer,
  WorkspaceMemberCreationRepository,
} from "#capabilities/workspace-member/adapters";
import {
  WorkspaceCreationRepository,
  workspaceLookupRepositoryPgLayer,
} from "#capabilities/workspace/adapters";

import { WorkspaceInvitationRecipientRepository } from "../capabilities/workspace-invitation/adapters.ts";

const operationsLayer = Layer.mergeAll(
  UserPreferencesOperations.layer.pipe(
    Layer.provide(userPreferencesRepositoryPgLayer)
  ),
  WorkspaceCreationOperations.layer.pipe(
    Layer.provide(
      SessionOperations.layer.pipe(Layer.provide(SessionRepository.layer))
    ),
    Layer.provide(WorkspaceCreationRepository.layer),
    Layer.provide(
      BillingSettingsCreationOperations.layer.pipe(
        Layer.provide(BillingSettingsCreationRepository.layer)
      )
    )
  ),
  WorkspaceInvitationRecipientOperations.layer.pipe(
    Layer.provide(WorkspaceInvitationRecipientRepository.layer),
    Layer.provide(workspaceMemberLookupRepositoryPgLayer),
    Layer.provide(workspaceLookupRepositoryPgLayer)
  )
).pipe(
  Layer.provide(
    WorkspaceMemberCreationOperations.layer.pipe(
      Layer.provide(WorkspaceMemberCreationRepository.layer)
    )
  )
);

/** Request-scoped user services. They do not require Workspace membership. */
export const userExecutionLayer = Layer.mergeAll(
  UserPreferencesQueries.layer,
  WorkspaceQueries.layer,
  operationsLayer
);

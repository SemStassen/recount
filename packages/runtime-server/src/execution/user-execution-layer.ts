import { UserPreferencesOperations } from "@recount/domain/identity/operations";
import { Layer } from "effect";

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
import { WorkspaceInvitationRecipientRepository } from "#capabilities/workspace-invitation/adapters";
import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";
import {
  selfWorkspaceMemberLookupRepositoryPgLayer,
  WorkspaceMemberCreationRepository,
} from "#capabilities/workspace-member/adapters";
import {
  WorkspaceCreationRepository,
  workspaceLookupRepositoryPgLayer,
} from "#capabilities/workspace/adapters";

const operationsLayer = Layer.mergeAll(
  UserPreferencesOperations.layer.pipe(
    Layer.provide(userPreferencesRepositoryPgLayer)
  ),
  WorkspaceCreationOperations.layer.pipe(
    Layer.provide(
      SessionOperations.layer.pipe(Layer.provide(SessionRepository.layer))
    ),
    Layer.provide(WorkspaceCreationRepository.layer),
    Layer.provide(selfWorkspaceMemberLookupRepositoryPgLayer)
  ),
  WorkspaceInvitationRecipientOperations.layer.pipe(
    Layer.provide(WorkspaceInvitationRecipientRepository.layer),
    Layer.provide(selfWorkspaceMemberLookupRepositoryPgLayer),
    Layer.provide(workspaceLookupRepositoryPgLayer)
  )
).pipe(
  Layer.provide(
    WorkspaceMemberCreationOperations.layer.pipe(
      Layer.provide(WorkspaceMemberCreationRepository.layer)
    )
  )
);

export const userExecutionLayer = Layer.mergeAll(
  UserPreferencesQueries.layer,
  WorkspaceQueries.layer,
  operationsLayer
);

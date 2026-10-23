import { Layer } from "effect";

import { UserPreferencesRepository } from "#capabilities/identity";
import { SessionRepository } from "#capabilities/identity/adapters";
import {
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "#capabilities/workspace";
import { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberCreationOperations } from "#capabilities/workspace-member";
import {
  WorkspaceMemberLookupRepositoryPgLayer,
  WorkspaceMemberCreationRepository,
} from "#capabilities/workspace-member/adapters";
import {
  WorkspaceCreationRepository,
  WorkspaceLookupRepositoryPgLayer,
} from "#capabilities/workspace/adapters";

import { WorkspaceInvitationRecipientRepository } from "../capabilities/workspace-invitation/adapters.ts";

const operationsLayer = Layer.mergeAll(
  WorkspaceCreationOperations.layer.pipe(
    Layer.provide(SessionRepository.layer),
    Layer.provide(WorkspaceCreationRepository.layer)
  ),
  WorkspaceInvitationRecipientOperations.layer.pipe(
    Layer.provide(WorkspaceInvitationRecipientRepository.layer),
    Layer.provide(WorkspaceMemberLookupRepositoryPgLayer),
    Layer.provide(WorkspaceLookupRepositoryPgLayer)
  )
).pipe(
  Layer.provide(
    WorkspaceMemberCreationOperations.layer.pipe(
      Layer.provide(WorkspaceMemberCreationRepository.layer)
    )
  )
);

/** Request-scoped user services; no Workspace membership is required. */
export const UserExecutionLayer = Layer.mergeAll(
  UserPreferencesRepository.layer,
  WorkspaceQueries.layer,
  operationsLayer
);

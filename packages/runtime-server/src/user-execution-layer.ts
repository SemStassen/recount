import { Layer } from "effect";

import { SessionRepository } from "#modules/identity/composition";
import {
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "#modules/workspace";
import {
  WorkspaceInvitationRecipientOperations,
  WorkspaceInvitationRecipientQueries,
} from "#modules/workspace-invitation";
import { WorkspaceMemberCreationOperations } from "#modules/workspace-member";
import {
  WorkspaceMemberLookupRepositoryLayer,
  WorkspaceMemberCreationRepository,
} from "#modules/workspace-member/composition";
import {
  WorkspaceCreationRepository,
  WorkspaceLookupRepositoryLayer,
} from "#modules/workspace/composition";

import { WorkspaceInvitationRecipientRepository } from "./modules/workspace-invitation/composition.ts";

const operationsLayer = Layer.mergeAll(
  WorkspaceCreationOperations.layer.pipe(
    Layer.provide(SessionRepository.layer),
    Layer.provide(WorkspaceCreationRepository.layer)
  ),
  WorkspaceInvitationRecipientOperations.layer.pipe(
    Layer.provide(WorkspaceInvitationRecipientRepository.layer),
    Layer.provide(WorkspaceMemberLookupRepositoryLayer),
    Layer.provide(WorkspaceLookupRepositoryLayer)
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
  WorkspaceQueries.layer,
  WorkspaceInvitationRecipientQueries.layer,
  operationsLayer
);

export type UserExecutionServices = Layer.Success<typeof UserExecutionLayer>;

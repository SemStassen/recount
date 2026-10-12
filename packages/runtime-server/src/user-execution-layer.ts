import { Layer } from "effect";

import { SessionRepository } from "#modules/identity/composition";
import {
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "#modules/workspace";
import { WorkspaceMemberCreationOperations } from "#modules/workspace-member";
import { WorkspaceMemberLookupRepositoryLayer } from "#modules/workspace-member/composition";
import {
  WorkspaceCreationRepository,
  WorkspaceLookupRepositoryLayer,
} from "#modules/workspace/composition";

import { WorkspaceInvitationRecipientOperations } from "./modules/workspace-invitation/workspace-invitation-recipient-operations.ts";
import { WorkspaceInvitationRecipientQueries } from "./modules/workspace-invitation/workspace-invitation-recipient-queries.ts";
import { WorkspaceInvitationRecipientRepository } from "./modules/workspace-invitation/workspace-invitation-recipient-repository.ts";
import { WorkspaceMemberCreationRepository } from "./modules/workspace-member/workspace-member-creation-repository.ts";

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

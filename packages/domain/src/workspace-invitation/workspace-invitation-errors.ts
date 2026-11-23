import { WorkspaceInvitationId } from "@recount/kernel";
import { Schema } from "effect";

import { WorkspaceInvitationStatus } from "./workspace-invitation-status.ts";

export class WorkspaceInvitationNotFoundError extends Schema.TaggedError<WorkspaceInvitationNotFoundError>()(
  "workspace-invitation/WorkspaceInvitationNotFoundError",
  { workspaceInvitationId: WorkspaceInvitationId }
) {}

export class WorkspaceInvitationNotPendingError extends Schema.TaggedError<WorkspaceInvitationNotPendingError>()(
  "workspace-invitation/WorkspaceInvitationNotPendingError",
  {
    workspaceInvitationId: WorkspaceInvitationId,
    status: WorkspaceInvitationStatus.pick(
      WorkspaceInvitationStatus.literals.filter(
        (status): status is Exclude<WorkspaceInvitationStatus, "pending"> =>
          status !== "pending"
      )
    ),
  }
) {}

export class WorkspaceInvitationExpiredError extends Schema.TaggedError<WorkspaceInvitationExpiredError>()(
  "workspace-invitation/WorkspaceInvitationExpiredError",
  { workspaceInvitationId: WorkspaceInvitationId }
) {}

export class WorkspaceInvitationAlreadyMemberError extends Schema.TaggedError<WorkspaceInvitationAlreadyMemberError>()(
  "workspace-invitation/WorkspaceInvitationAlreadyMemberError",
  {}
) {}

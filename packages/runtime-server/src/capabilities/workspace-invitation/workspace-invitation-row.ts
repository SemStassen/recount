import {
  PendingWorkspaceInvitation,
  WorkspaceInvitation,
} from "@recount/domain/workspace-invitation";
import { Schema, Struct } from "effect";

export const WorkspaceInvitationRow = Schema.Struct({
  ...WorkspaceInvitation.fields,
  expiresAt: Schema.DateTimeUtcFromDate,
});

/** What an update may change: never the id or the Workspace. */
export const WorkspaceInvitationValues = Schema.Struct(
  Struct.omit(WorkspaceInvitationRow.fields, ["id", "workspaceId"])
);

export const PendingWorkspaceInvitationRow = Schema.Struct({
  ...PendingWorkspaceInvitation.fields,
  expiresAt: Schema.DateTimeUtcFromDate,
});

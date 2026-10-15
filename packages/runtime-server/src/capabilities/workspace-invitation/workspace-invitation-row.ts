import { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { Schema } from "effect";

export const WorkspaceInvitationRow = Schema.Struct({
  ...WorkspaceInvitation.fields,
  expiresAt: Schema.DateTimeUtcFromDate,
});

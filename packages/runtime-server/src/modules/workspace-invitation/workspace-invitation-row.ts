import { WorkspaceInvitation } from "@recount/modules/workspace-invitation";
import { Schema } from "effect";

export const WorkspaceInvitationRow = Schema.Struct({
  ...WorkspaceInvitation.fields,
  expiresAt: Schema.DateTimeUtcFromDate,
});

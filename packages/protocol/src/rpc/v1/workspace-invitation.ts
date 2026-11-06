import {
  WorkspaceId,
  WorkspaceInvitationId,
  EmailAddress,
} from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceInvitation = Schema.Struct({
  id: WorkspaceInvitationId,
  workspaceId: WorkspaceId,
  email: EmailAddress,
  status: Schema.Literals(["pending", "accepted", "revoked"]),
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;

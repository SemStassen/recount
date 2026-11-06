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
  // A pending invitation reads as expired from `expiresAt` on, by the server clock.
  status: Schema.Literals(["pending", "accepted", "revoked", "expired"]),
  expiresAt: Schema.DateTimeUtc,
});

export type WorkspaceInvitation = typeof WorkspaceInvitation.Type;

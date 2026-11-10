import { Schema } from "effect";

export const WorkspaceInvitationStatus = Schema.Literals([
  "pending",
  "accepted",
  "revoked",
]);

export type WorkspaceInvitationStatus = typeof WorkspaceInvitationStatus.Type;

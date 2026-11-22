import { WorkspaceInvitation } from "@recount/domain/workspace-invitation";

export const RpcWorkspaceInvitation = WorkspaceInvitation.annotate({
  identifier: "RpcWorkspaceInvitation",
});

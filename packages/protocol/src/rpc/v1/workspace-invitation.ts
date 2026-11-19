import { WorkspaceInvitation } from "@recount/domain/workspace-invitation";

export const RpcV1WorkspaceInvitation = WorkspaceInvitation.annotate({
  identifier: "RpcV1WorkspaceInvitation",
});

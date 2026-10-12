import { WorkspaceInvitation } from "@recount/modules/workspace-invitation";

import { AppRpcClient } from "#lib/services/rpc-client.ts";

import { workspaceMutation } from "./workspace-rpc.ts";

export const inviteWorkspaceMemberMutation = workspaceMutation(
  AppRpcClient.mutation("v1/workspace-invitation/invite"),
  { schema: WorkspaceInvitation }
);

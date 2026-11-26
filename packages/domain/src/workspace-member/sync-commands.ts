import { anyWorkspaceMember, WorkspaceCommand } from "@recount/kernel";

import { WorkspaceMemberPatch } from "./workspace-member.ts";

export const UpdateSelfWorkspaceMemberCommand = WorkspaceCommand(
  "workspace-member/UpdateSelfWorkspaceMember",
  {
    patch: WorkspaceMemberPatch,
  },
  { lane: "sync", access: anyWorkspaceMember, rejects: [] }
);

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

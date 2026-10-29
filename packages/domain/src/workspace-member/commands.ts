import { TaggedCommand } from "@recount/kernel";

import { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import { WorkspaceMemberPatch } from "./workspace-member.ts";

export const UpdateSelfWorkspaceMemberCommand = TaggedCommand(
  "workspace-member/UpdateSelfWorkspaceMember",
  {
    patch: WorkspaceMemberPatch,
  },
  { rejects: [WorkspaceMemberNotFoundError] }
);

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

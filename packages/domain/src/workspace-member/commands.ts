import { anyMember, TaggedCommand } from "@recount/kernel";

import { WorkspaceMemberPatch } from "./workspace-member.ts";

export const UpdateSelfWorkspaceMemberCommand = TaggedCommand(
  "workspace-member/UpdateSelfWorkspaceMember",
  {
    patch: WorkspaceMemberPatch,
  },
  { access: anyMember, rejects: [] }
);

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

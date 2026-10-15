import { Schema } from "effect";

import { WorkspaceMemberPatch } from "./workspace-member.ts";

export const UpdateSelfWorkspaceMemberCommand = Schema.Struct({
  patch: WorkspaceMemberPatch,
});

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

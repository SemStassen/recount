import { Schema, Struct } from "effect";

import { WorkspaceMember } from "./workspace-member.ts";

/** What a Member may change about themselves: never the id, the Workspace or the role. */
export const WorkspaceMemberValues = Schema.Struct(
  Struct.pick(WorkspaceMember.fields, ["username", "avatarFileId"])
);

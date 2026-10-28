import {
  FileId,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Schema } from "effect";

export const WorkspaceMemberUsername = Schema.Trim.check(
  Schema.isMinLength(1)
).pipe(Schema.brand("WorkspaceMemberUsername"));

export const WorkspaceMember = Schema.Struct({
  id: WorkspaceMemberId,
  userId: UserId,
  role: WorkspaceRole,
  username: WorkspaceMemberUsername,
  avatarFileId: Schema.NullOr(FileId),
});

export type WorkspaceMember = typeof WorkspaceMember.Type;

export const WorkspaceMemberPatch = Schema.Struct({
  username: Schema.optionalKey(WorkspaceMemberUsername),
  avatarFileId: Schema.optionalKey(WorkspaceMember.fields.avatarFileId),
});

export type WorkspaceMemberPatch = typeof WorkspaceMemberPatch.Type;

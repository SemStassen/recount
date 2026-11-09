import {
  FileId,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

export const WorkspaceMemberUsername = Schema.Trim.check(
  Schema.isMinLength(1)
).pipe(Schema.brand("WorkspaceMemberUsername"));

export type WorkspaceMemberUsername = typeof WorkspaceMemberUsername.Type;

export const WorkspaceMember = Schema.Struct({
  id: WorkspaceMemberId,
  userId: UserId,
  role: WorkspaceRole,
  username: WorkspaceMemberUsername,
  avatarFileId: Schema.NullOr(FileId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type WorkspaceMember = typeof WorkspaceMember.Type;

export const WorkspaceMemberPatch = Schema.Struct({
  username: Schema.optionalKey(WorkspaceMember.fields.username),
  // Not the entity field: its constructor default would fill a Patch that leaves it out.
  avatarFileId: Schema.optionalKey(Schema.NullOr(FileId)),
});

export type WorkspaceMemberPatch = typeof WorkspaceMemberPatch.Type;

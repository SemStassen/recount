import {
  EmailAddress,
  FileId,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect, Schema, Struct } from "effect";

export const WorkspaceMemberUsername = Schema.Trim.check(
  Schema.isMinLength(1)
).pipe(Schema.brand("WorkspaceMemberUsername"));

const WorkspaceMemberFields = Schema.Struct({
  id: WorkspaceMemberId,
  username: WorkspaceMemberUsername,
  avatarFileId: Schema.NullOr(FileId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

/** A Workspace Member that a User signs in as. */
export const ActiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("active"),
  ...WorkspaceMemberFields.fields,
  userId: UserId,
  role: WorkspaceRole,
});

export type ActiveWorkspaceMember = typeof ActiveWorkspaceMember.Type;

/** Holds imported work for a person who has not joined. Nobody signs in as it until a User with its email claims it. */
export const ImportedWorkspaceMember = Schema.Struct({
  status: Schema.Literal("imported"),
  ...WorkspaceMemberFields.fields,
  email: EmailAddress,
});

export type ImportedWorkspaceMember = typeof ImportedWorkspaceMember.Type;

export const WorkspaceMember = Schema.Union([
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
]).pipe(Schema.toTaggedUnion("status"));

export type WorkspaceMember = typeof WorkspaceMember.Type;

export const WorkspaceMemberPatch = Schema.Struct({
  username: Schema.optionalKey(WorkspaceMemberUsername),
  avatarFileId: Schema.optionalKey(Schema.NullOr(FileId)),
});

export type WorkspaceMemberPatch = typeof WorkspaceMemberPatch.Type;

/** The User keeps the Member's id and history and gets the role the invitation grants. The email now comes from the User. */
export function claimImportedWorkspaceMember(
  member: ImportedWorkspaceMember,
  userId: UserId,
  role: WorkspaceRole
): ActiveWorkspaceMember {
  return ActiveWorkspaceMember.make({
    ...Struct.omit(member, ["email"]),
    status: "active",
    userId,
    role,
  });
}

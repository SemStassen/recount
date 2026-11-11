import {
  FileId,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Array, Effect, Option, Schema } from "effect";

export const WorkspaceMemberUsername = Schema.Trim.check(
  Schema.isMinLength(1)
).pipe(Schema.brand("WorkspaceMemberUsername"));

export type WorkspaceMemberUsername = typeof WorkspaceMemberUsername.Type;

const WorkspaceMemberFields = Schema.Struct({
  id: WorkspaceMemberId,
  username: WorkspaceMemberUsername,
  avatarFileId: Schema.NullOr(FileId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export const ActiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("active"),
  ...WorkspaceMemberFields.fields,
  userId: UserId,
  role: WorkspaceRole,
});

export type ActiveWorkspaceMember = typeof ActiveWorkspaceMember.Type;

/** Claimed by a User whose verified email matches one on its Workspace Member Links. */
export const ImportedWorkspaceMember = Schema.Struct({
  status: Schema.Literal("imported"),
  ...WorkspaceMemberFields.fields,
});

export type ImportedWorkspaceMember = typeof ImportedWorkspaceMember.Type;

export const WorkspaceMember = Schema.Union([
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
]).pipe(Schema.toTaggedUnion("status"));

export type WorkspaceMember = typeof WorkspaceMember.Type;

export const WorkspaceMemberPatch = Schema.Struct({
  username: Schema.optionalKey(WorkspaceMemberFields.fields.username),
  // Not the entity field: its constructor default would fill a Patch that leaves it out.
  avatarFileId: Schema.optionalKey(Schema.NullOr(FileId)),
});

export type WorkspaceMemberPatch = typeof WorkspaceMemberPatch.Type;

export function claimImportedWorkspaceMember(
  importedWorkspaceMember: ImportedWorkspaceMember,
  userId: UserId,
  role: WorkspaceRole
): ActiveWorkspaceMember {
  return ActiveWorkspaceMember.make({
    ...importedWorkspaceMember,
    status: "active",
    userId,
    role,
  });
}

/** The Member an email belongs to: an Active Member wins over an Imported one. */
export function findWorkspaceMemberForEmail(
  workspaceMembers: ReadonlyArray<WorkspaceMember>
): Option.Option<WorkspaceMember> {
  return Array.findFirst(workspaceMembers, WorkspaceMember.guards.active).pipe(
    Option.orElse(() =>
      Array.findFirst(workspaceMembers, WorkspaceMember.guards.imported)
    )
  );
}

import {
  AuthorizationError,
  FileId,
  hasPermission,
  hasRoleAtLeast,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Array, Effect, Option, Schema } from "effect";

import { LastWorkspaceOwnerError } from "./workspace-member-errors.ts";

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

/** Keeps its history without access. A removed Member keeps its User, so rejoining finds it. */
export const InactiveWorkspaceMember = Schema.Struct({
  status: Schema.Literal("inactive"),
  ...WorkspaceMemberFields.fields,
  userId: Schema.NullOr(UserId).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  role: Schema.Null.pipe(Schema.withConstructorDefault(Effect.succeed(null))),
});

export type InactiveWorkspaceMember = typeof InactiveWorkspaceMember.Type;

export const WorkspaceMember = Schema.Union([
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
]).pipe(Schema.toTaggedUnion("status"));

export type WorkspaceMember = typeof WorkspaceMember.Type;

export const WorkspaceMemberPatch = Schema.Struct({
  username: Schema.optionalKey(WorkspaceMemberFields.fields.username),
  // Not the entity field: its constructor default would fill a Patch that leaves it out.
  avatarFileId: Schema.optionalKey(Schema.NullOr(FileId)),
});

export type WorkspaceMemberPatch = typeof WorkspaceMemberPatch.Type;

/** None for an Active Member, and for one that still belongs to another User. */
export function claimWorkspaceMember(
  workspaceMember: WorkspaceMember,
  userId: UserId,
  role: WorkspaceRole
): Option.Option<ActiveWorkspaceMember> {
  return WorkspaceMember.guards.inactive(workspaceMember) &&
    (workspaceMember.userId === null || workspaceMember.userId === userId)
    ? Option.some(
        ActiveWorkspaceMember.make({
          ...workspaceMember,
          status: "active",
          userId,
          role,
        })
      )
    : Option.none();
}

/** The role is dropped, so a later claim takes the invitation's role and never restores an Owner. */
function deactivateWorkspaceMember(
  activeWorkspaceMember: ActiveWorkspaceMember
): InactiveWorkspaceMember {
  return InactiveWorkspaceMember.make({
    ...activeWorkspaceMember,
    status: "inactive",
    role: null,
  });
}

/** A Workspace keeps an Owner, so its last one cannot leave. */
export function leaveWorkspace({
  workspaceMember,
  activeWorkspaceMembers,
}: {
  readonly workspaceMember: ActiveWorkspaceMember;
  readonly activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>;
}): Effect.Effect<InactiveWorkspaceMember, LastWorkspaceOwnerError> {
  return workspaceMember.role === "owner" &&
    !activeWorkspaceMembers.some(
      ({ id, role }) => role === "owner" && id !== workspaceMember.id
    )
    ? Effect.fail(
        new LastWorkspaceOwnerError({ workspaceMemberId: workspaceMember.id })
      )
    : Effect.succeed(deactivateWorkspaceMember(workspaceMember));
}

/** A Member removes another, never itself, with Manage Members and a role at least as high as theirs. */
export const canRemoveWorkspaceMember = (
  actor: Pick<ActiveWorkspaceMember, "id" | "role">,
  workspaceMember: Pick<ActiveWorkspaceMember, "id" | "role">
) =>
  actor.id !== workspaceMember.id &&
  hasPermission(actor.role, "manageMembers") &&
  hasRoleAtLeast(actor.role, workspaceMember.role);

/** No Owner rule: an Owner who removes another Owner is a second Owner, so only leaving can take the last one. */
export function removeWorkspaceMember(
  actor: Pick<ActiveWorkspaceMember, "id" | "role">,
  workspaceMember: ActiveWorkspaceMember
): Effect.Effect<InactiveWorkspaceMember, AuthorizationError> {
  return canRemoveWorkspaceMember(actor, workspaceMember)
    ? Effect.succeed(deactivateWorkspaceMember(workspaceMember))
    : Effect.fail(new AuthorizationError());
}

/** The Member an email belongs to: an Active Member wins over an Inactive one. */
export function findWorkspaceMemberForEmail(
  workspaceMembers: ReadonlyArray<WorkspaceMember>
): Option.Option<WorkspaceMember> {
  return Array.findFirst(workspaceMembers, WorkspaceMember.guards.active).pipe(
    Option.orElse(() =>
      Array.findFirst(workspaceMembers, WorkspaceMember.guards.inactive)
    )
  );
}

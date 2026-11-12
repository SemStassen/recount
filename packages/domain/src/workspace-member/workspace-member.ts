import {
  AuthorizationError,
  FileId,
  hasPermission,
  hasRoleAtLeast,
  UserId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { Array, Effect, Option, Schema, Struct } from "effect";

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

/** Another User never takes over a Member that still belongs to someone. */
export function canClaimWorkspaceMember(
  workspaceMember: WorkspaceMember,
  userId: UserId
): workspaceMember is InactiveWorkspaceMember {
  return (
    WorkspaceMember.guards.inactive(workspaceMember) &&
    (workspaceMember.userId === null || workspaceMember.userId === userId)
  );
}

export function claimInactiveWorkspaceMember(
  inactiveWorkspaceMember: InactiveWorkspaceMember,
  userId: UserId,
  role: WorkspaceRole
): ActiveWorkspaceMember {
  return ActiveWorkspaceMember.make({
    ...inactiveWorkspaceMember,
    status: "active",
    userId,
    role,
  });
}

/** The role is dropped, so a later claim takes the invitation's role and never restores an Owner. */
export function deactivateWorkspaceMember(
  activeWorkspaceMember: ActiveWorkspaceMember
): InactiveWorkspaceMember {
  return InactiveWorkspaceMember.make({
    ...Struct.omit(activeWorkspaceMember, ["role"]),
    status: "inactive",
  });
}

/** A Member removes another only with Manage Members and a role at least as high as theirs. */
export const canRemoveWorkspaceMember = (
  actorRole: WorkspaceRole,
  role: WorkspaceRole
) =>
  hasPermission(actorRole, "manageMembers") && hasRoleAtLeast(actorRole, role);

export function requireCanRemoveWorkspaceMember({
  actor,
  workspaceMember,
  activeWorkspaceMembers,
}: {
  readonly actor: WorkspaceActorShape;
  readonly workspaceMember: ActiveWorkspaceMember;
  readonly activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>;
}): Effect.Effect<void, AuthorizationError | LastWorkspaceOwnerError> {
  if (
    actor.workspaceMemberId !== workspaceMember.id &&
    !canRemoveWorkspaceMember(actor.role, workspaceMember.role)
  ) {
    return Effect.fail(
      hasPermission(actor.role, "manageMembers")
        ? new AuthorizationError()
        : new AuthorizationError({ permission: "manageMembers" })
    );
  }

  if (
    workspaceMember.role === "owner" &&
    !activeWorkspaceMembers.some(
      ({ id, role }) => role === "owner" && id !== workspaceMember.id
    )
  ) {
    return Effect.fail(
      new LastWorkspaceOwnerError({ workspaceMemberId: workspaceMember.id })
    );
  }

  return Effect.void;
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

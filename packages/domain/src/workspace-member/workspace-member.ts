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

export function claimWorkspaceMember(
  workspaceMember: WorkspaceMember,
  userId: UserId,
  role: WorkspaceRole
): Option.Option<ActiveWorkspaceMember> {
  if (
    !WorkspaceMember.guards.inactive(workspaceMember) ||
    (workspaceMember.userId !== null && workspaceMember.userId !== userId)
  ) {
    return Option.none();
  }

  return Option.some(
    ActiveWorkspaceMember.make({
      ...workspaceMember,
      status: "active",
      userId,
      role,
    })
  );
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

const isLastWorkspaceOwner = (
  workspaceMember: ActiveWorkspaceMember,
  activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>
) =>
  workspaceMember.role === "owner" &&
  !activeWorkspaceMembers.some(
    ({ id, role }) => role === "owner" && id !== workspaceMember.id
  );

export function leaveWorkspace({
  workspaceMember,
  activeWorkspaceMembers,
}: {
  readonly workspaceMember: ActiveWorkspaceMember;
  readonly activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>;
}): Effect.Effect<InactiveWorkspaceMember, LastWorkspaceOwnerError> {
  if (isLastWorkspaceOwner(workspaceMember, activeWorkspaceMembers)) {
    return Effect.fail(
      new LastWorkspaceOwnerError({ workspaceMemberId: workspaceMember.id })
    );
  }

  return Effect.succeed(deactivateWorkspaceMember(workspaceMember));
}

/** An actor with Manage Members gives roles up to its own, to a Member whose role is not above its own. */
export function assignableWorkspaceRoles(
  actor: Pick<ActiveWorkspaceMember, "role">,
  workspaceMember: Pick<ActiveWorkspaceMember, "role">
): ReadonlyArray<WorkspaceRole> {
  if (
    !hasPermission(actor.role, "manageMembers") ||
    !hasRoleAtLeast(actor.role, workspaceMember.role)
  ) {
    return [];
  }

  return WorkspaceRole.literals.filter((role) =>
    hasRoleAtLeast(actor.role, role)
  );
}

export function changeWorkspaceMemberRole({
  actor,
  workspaceMember,
  role,
  activeWorkspaceMembers,
}: {
  readonly actor: Pick<ActiveWorkspaceMember, "role">;
  readonly workspaceMember: ActiveWorkspaceMember;
  readonly role: WorkspaceRole;
  readonly activeWorkspaceMembers: ReadonlyArray<ActiveWorkspaceMember>;
}): Effect.Effect<
  ActiveWorkspaceMember,
  AuthorizationError | LastWorkspaceOwnerError
> {
  if (!assignableWorkspaceRoles(actor, workspaceMember).includes(role)) {
    return Effect.fail(new AuthorizationError());
  }

  if (
    role !== "owner" &&
    isLastWorkspaceOwner(workspaceMember, activeWorkspaceMembers)
  ) {
    return Effect.fail(
      new LastWorkspaceOwnerError({ workspaceMemberId: workspaceMember.id })
    );
  }

  return Effect.succeed(
    ActiveWorkspaceMember.make({ ...workspaceMember, role })
  );
}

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
  if (!canRemoveWorkspaceMember(actor, workspaceMember)) {
    return Effect.fail(new AuthorizationError());
  }

  return Effect.succeed(deactivateWorkspaceMember(workspaceMember));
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

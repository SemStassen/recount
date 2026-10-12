import {
  EmailAddress,
  generateUUID,
  SessionId,
  UserActor,
  UserId,
  WorkspaceActor,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";

export type UserFixture = ReturnType<typeof makeUserFixture>;

/** Construct a User without persisting it or creating memberships. */
export const makeUserFixture = (
  options: {
    readonly fullName?: string;
  } = {}
) => {
  const id = UserId.make(generateUUID());

  return {
    id,
    fullName: options.fullName ?? "Test user",
    email: `${id}@example.test`,
  };
};

export type WorkspaceFixture = ReturnType<typeof makeWorkspaceFixture>;

/** Construct only a Workspace; people and authority are explicit. */
export const makeWorkspaceFixture = (
  options: {
    readonly name?: string;
    readonly slug?: string;
  } = {}
) => {
  const id = WorkspaceId.make(generateUUID());

  return {
    id,
    name: options.name ?? "Test workspace",
    slug: options.slug ?? `test-${id}`,
  };
};

export type WorkspaceMemberFixture = ReturnType<
  typeof makeWorkspaceMemberFixture
>;

/** Link an existing User and Workspace; derive authority without persisting it. */
export const makeWorkspaceMemberFixture = ({
  workspace,
  user,
  role = "member",
  username = `test-${user.id}`,
}: {
  readonly workspace: WorkspaceFixture;
  readonly user: UserFixture;
  readonly role?: WorkspaceRole;
  readonly username?: string;
}) => {
  const id = WorkspaceMemberId.make(generateUUID());

  return {
    user,
    member: { id, workspaceId: workspace.id, userId: user.id, role, username },
    actor: WorkspaceActor.of({
      workspaceId: workspace.id,
      workspaceMemberId: id,
      role,
    }),
  };
};

/** Derive session authority without persisting a User or session. */
export const makeUserActorFixture = (
  user: UserFixture,
  options: {
    readonly sessionId?: SessionId;
    readonly emailVerified?: boolean;
  } = {}
) =>
  UserActor.of({
    sessionId: options.sessionId ?? SessionId.make(generateUUID()),
    userId: user.id,
    fullName: user.fullName,
    email: EmailAddress.make(user.email),
    emailVerified: options.emailVerified ?? true,
  });

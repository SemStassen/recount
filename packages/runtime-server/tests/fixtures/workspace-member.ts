import { workspaceMembersTable } from "@recount/db";
import type { User } from "@recount/domain/identity";
import type { Workspace } from "@recount/domain/workspace";
import {
  WorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import {
  generateUUID,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";

import { given } from "./given.ts";

/** Construct a User's membership without persisting it; `givenWorkspaceMember` places it in a Workspace. */
export const makeWorkspaceMemberFixture = ({
  user,
  role = "member",
  username = `test-${user.id}`,
}: {
  readonly user: User;
  readonly role?: WorkspaceRole;
  readonly username?: string;
}) =>
  WorkspaceMember.make({
    id: WorkspaceMemberId.make(generateUUID()),
    userId: user.id,
    role,
    username: WorkspaceMemberUsername.make(username),
  });

/** Derive a member's Workspace authority without persisting it. */
export const makeWorkspaceActorFixture = ({
  workspace,
  member,
}: {
  readonly workspace: Workspace;
  readonly member: WorkspaceMember;
}) =>
  WorkspaceActor.of({
    workspaceId: workspace.id,
    workspaceMemberId: member.id,
    role: member.role,
  });

export const givenWorkspaceMember = ({
  workspace,
  member,
}: {
  readonly workspace: Workspace;
  readonly member: WorkspaceMember;
}) => given(workspaceMembersTable, { ...member, workspaceId: workspace.id });

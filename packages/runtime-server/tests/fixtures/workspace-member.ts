import {
  generateUUID,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";

import type { UserFixture } from "./user.ts";
import type { WorkspaceFixture } from "./workspace.ts";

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
    _tag: "WorkspaceMember" as const,
    user,
    member: { id, workspaceId: workspace.id, userId: user.id, role, username },
    actor: WorkspaceActor.of({
      workspaceId: workspace.id,
      workspaceMemberId: id,
      role,
    }),
  };
};

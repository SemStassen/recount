import { Database, workspaceMembersTable } from "@recount/db";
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
import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";

import { seedUser } from "./user.ts";

export type WorkspaceMemberSeed = Effect.Success<
  ReturnType<typeof seedWorkspaceMember>
>;

/**
 * Store a membership, and a new User unless one is passed, and return both
 * with the authority they act with. The least-privileged role is the default.
 */
export const seedWorkspaceMember = Effect.fn("seedWorkspaceMember")(function* ({
  workspace,
  user,
  role = "member",
  username,
}: {
  readonly workspace: Workspace;
  readonly user?: User;
  readonly role?: WorkspaceRole;
  readonly username?: string;
}) {
  const database = yield* Database;
  const memberUser = user ?? (yield* seedUser());

  const member = WorkspaceMember.make({
    id: WorkspaceMemberId.make(generateUUID()),
    userId: memberUser.id,
    role,
    username: WorkspaceMemberUsername.make(username ?? `test-${memberUser.id}`),
  });

  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({
      id: member.id,
      workspaceId: workspace.id,
      userId: member.userId,
      role: member.role,
      username: member.username,
    } satisfies WorkspaceMember & { readonly workspaceId: WorkspaceId })
    .execute();

  return {
    user: memberUser,
    member,
    actor: WorkspaceActor.of({
      workspaceId: workspace.id,
      workspaceMemberId: member.id,
      role,
    }),
  };
});

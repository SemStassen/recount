import {
  Database,
  workspaceMembersTable,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import type { User } from "@recount/domain/identity";
import type { Workspace } from "@recount/domain/workspace";
import {
  WorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import {
  generateUuid,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceId, WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";

import { seedUser } from "./user.ts";

export type WorkspaceMemberSeed = Effect.Success<
  ReturnType<typeof seedWorkspaceMember>
>;

/** Store an existing User's membership of a Workspace, with the authority it acts with. */
export const seedWorkspaceMember = Effect.fnUntraced(function* ({
  user,
  workspace,
  role,
  username = `test-${user.id}`,
}: {
  readonly user: User;
  readonly workspace: Workspace;
  readonly role: WorkspaceRole;
  readonly username?: string;
}) {
  const database = yield* Database;

  const member = WorkspaceMember.make({
    id: WorkspaceMemberId.make(generateUuid()),
    userId: user.id,
    role,
    username: WorkspaceMemberUsername.make(username),
  });

  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({
      id: member.id,
      workspaceId: workspace.id,
      userId: member.userId,
      role: member.role,
      username: member.username,
      avatarFileId: member.avatarFileId,
    } satisfies WorkspaceMember & { readonly workspaceId: WorkspaceId })
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({ workspaceId: workspace.id })
      )
    );

  return {
    user,
    member,
    actor: WorkspaceActor.of({
      workspaceId: workspace.id,
      workspaceMemberId: member.id,
      role,
    }),
  };
});

/** Store a new User together with their membership of a Workspace. */
export const seedUserWithWorkspaceMembership = Effect.fnUntraced(function* ({
  workspace,
  role,
}: {
  readonly workspace: Workspace;
  readonly role: WorkspaceRole;
}) {
  return yield* seedWorkspaceMember({
    user: yield* seedUser(),
    workspace,
    role,
  });
});

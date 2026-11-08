import { Database, workspaceMembersTable } from "@recount/db";
import type { User } from "@recount/domain/identity";
import type { Workspace } from "@recount/domain/workspace";
import {
  ActiveWorkspaceMember,
  ImportedWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import {
  EmailAddress,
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

  const member = ActiveWorkspaceMember.make({
    status: "active",
    id: WorkspaceMemberId.make(generateUuid()),
    userId: user.id,
    role,
    username: WorkspaceMemberUsername.make(username),
  });

  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({
      status: member.status,
      id: member.id,
      workspaceId: workspace.id,
      userId: member.userId,
      role: member.role,
      username: member.username,
      avatarFileId: member.avatarFileId,
    } satisfies ActiveWorkspaceMember & { readonly workspaceId: WorkspaceId })
    .execute();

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

/** Store a Member that holds imported work for a person who has not joined. */
export const seedImportedWorkspaceMember = Effect.fnUntraced(function* ({
  workspace,
  email = `imported-${generateUuid()}@example.com`,
  username = "Imported",
}: {
  readonly workspace: Workspace;
  readonly email?: string;
  readonly username?: string;
}) {
  const database = yield* Database;

  const member = ImportedWorkspaceMember.make({
    status: "imported",
    id: WorkspaceMemberId.make(generateUuid()),
    email: EmailAddress.make(email),
    role: "member",
    username: WorkspaceMemberUsername.make(username),
  });

  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({
      status: member.status,
      id: member.id,
      workspaceId: workspace.id,
      email: member.email,
      role: member.role,
      username: member.username,
      avatarFileId: member.avatarFileId,
    } satisfies ImportedWorkspaceMember & { readonly workspaceId: WorkspaceId })
    .execute();

  return member;
});

import {
  Database,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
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
import type { WorkspaceRole } from "@recount/kernel";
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

  const activeWorkspaceMember = ActiveWorkspaceMember.make({
    status: "active",
    id: WorkspaceMemberId.make(generateUuid()),
    userId: user.id,
    role,
    username: WorkspaceMemberUsername.make(username),
  });

  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({ ...activeWorkspaceMember, workspaceId: workspace.id })
    .execute();

  return {
    user,
    activeWorkspaceMember,
    actor: WorkspaceActor.of({
      workspaceId: workspace.id,
      workspaceMemberId: activeWorkspaceMember.id,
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

/** Store a Member that holds work imported from Float for a person who has not joined, with its Workspace Member Link. */
export const seedImportedWorkspaceMember = Effect.fnUntraced(function* ({
  workspace,
  email,
  username,
}: {
  readonly workspace: Workspace;
  readonly email: string;
  readonly username: string;
}) {
  const database = yield* Database;

  const importedWorkspaceMember = ImportedWorkspaceMember.make({
    status: "imported",
    id: WorkspaceMemberId.make(generateUuid()),
    username: WorkspaceMemberUsername.make(username),
  });

  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values({ ...importedWorkspaceMember, workspaceId: workspace.id })
    .execute();

  yield* database.drizzle
    .insert(workspaceMemberLinksTable)
    .values({
      workspaceId: workspace.id,
      workspaceMemberId: importedWorkspaceMember.id,
      provider: "float",
      externalScopeId: "float",
      externalPersonId: generateUuid(),
      email: EmailAddress.make(email),
    })
    .execute();

  return importedWorkspaceMember;
});

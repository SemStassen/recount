import {
  Database,
  workspaceMemberLinksTable,
  workspaceMembersTable,
} from "@recount/db";
import type { User } from "@recount/domain/identity";
import type { Workspace } from "@recount/domain/workspace";
import {
  ActiveWorkspaceMember,
  InactiveWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import {
  ActorVia,
  EmailAddress,
  generateUuid,
  SessionId,
  WorkspaceActor,
  WorkspaceMemberId,
  Transaction,
} from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";

import { seedUser } from "./user.ts";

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
  const transaction = yield* Transaction;

  const activeWorkspaceMember = ActiveWorkspaceMember.make({
    avatarFileId: null,
    status: "active",
    id: WorkspaceMemberId.make(generateUuid()),
    userId: user.id,
    role,
    username: WorkspaceMemberUsername.make(username),
  });

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(workspaceMembersTable)
      .values({ ...activeWorkspaceMember, workspaceId: workspace.id })
      .execute()
  );

  return {
    user,
    activeWorkspaceMember,
    actor: WorkspaceActor.of({
      workspaceId: workspace.id,
      workspaceMemberId: activeWorkspaceMember.id,
      role,
      via: ActorVia.cases.Session.make({
        sessionId: SessionId.make(generateUuid()),
        desktopVersion: null,
      }),
    }),
  };
});

export type SeededWorkspaceMember = Effect.Success<
  ReturnType<typeof seedWorkspaceMember>
>;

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
export const seedInactiveWorkspaceMember = Effect.fnUntraced(function* ({
  workspace,
  email,
  username,
}: {
  readonly workspace: Workspace;
  readonly email: string;
  readonly username: string;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const inactiveWorkspaceMember = InactiveWorkspaceMember.make({
    avatarFileId: null,
    status: "inactive",
    id: WorkspaceMemberId.make(generateUuid()),
    username: WorkspaceMemberUsername.make(username),
  });

  yield* transaction.withTransaction(workspace.id)(
    Effect.gen(function* () {
      yield* database.drizzle
        .insert(workspaceMembersTable)
        .values({ ...inactiveWorkspaceMember, workspaceId: workspace.id })
        .execute();

      yield* database.drizzle
        .insert(workspaceMemberLinksTable)
        .values({
          workspaceId: workspace.id,
          workspaceMemberId: inactiveWorkspaceMember.id,
          provider: "float",
          externalScopeId: "float",
          externalPersonId: generateUuid(),
          email: EmailAddress.make(email),
        })
        .execute();
    })
  );

  return inactiveWorkspaceMember;
});

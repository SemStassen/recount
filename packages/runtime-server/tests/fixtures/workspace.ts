import {
  Database,
  usersTable,
  workspaceMembersTable,
  workspacesTable,
} from "@recount/db";
import {
  generateUUID,
  UserId,
  WorkspaceActor,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import type { WorkspaceRole } from "@recount/kernel";
import { Effect } from "effect";

interface WorkspaceFixtureOptions {
  readonly name?: string;
  readonly slug?: string;
  readonly role?: WorkspaceRole;
}

interface WorkspaceMemberFixtureOptions {
  readonly fullName?: string;
  readonly username?: string;
  readonly role?: WorkspaceRole;
}

/** Another identity in an existing Workspace; construction does not persist it. */
export const makeWorkspaceMemberFixture = (
  workspaceId: WorkspaceId,
  options: WorkspaceMemberFixtureOptions = {}
) => {
  const userId = UserId.make(generateUUID());
  const workspaceMemberId = WorkspaceMemberId.make(generateUUID());
  const role = options.role ?? "member";

  return {
    actor: WorkspaceActor.of({ workspaceId, workspaceMemberId, role }),
    user: {
      id: userId,
      fullName: options.fullName ?? "Test user",
      email: `${userId}@example.test`,
    },
    member: {
      id: workspaceMemberId,
      workspaceId,
      userId,
      role,
      username: options.username ?? `test-${userId}`,
    },
  };
};

export type WorkspaceMemberFixture = ReturnType<
  typeof makeWorkspaceMemberFixture
>;

/** A coherent identity graph; construction does not write or bind authority. */
export const makeWorkspaceFixture = (options: WorkspaceFixtureOptions = {}) => {
  const workspaceId = WorkspaceId.make(generateUUID());

  return {
    ...makeWorkspaceMemberFixture(workspaceId, {
      role: options.role ?? "owner",
    }),
    workspace: {
      id: workspaceId,
      name: options.name ?? "Test workspace",
      slug: options.slug ?? `test-${workspaceId}`,
    },
  };
};

export type WorkspaceFixture = ReturnType<typeof makeWorkspaceFixture>;

export const seedWorkspaceMember = Effect.fnUntraced(function* (
  fixture: WorkspaceMemberFixture
) {
  const database = yield* Database;

  yield* database.drizzle.insert(usersTable).values(fixture.user).execute();
  yield* database.drizzle
    .insert(workspaceMembersTable)
    .values(fixture.member)
    .execute();
});

/** Seed identity only; projects, assignments, and other scenario data stay local. */
export const seedWorkspace = Effect.fnUntraced(function* (
  fixture: WorkspaceFixture
) {
  const database = yield* Database;

  yield* database.drizzle
    .insert(workspacesTable)
    .values(fixture.workspace)
    .execute();
  yield* seedWorkspaceMember(fixture);
});

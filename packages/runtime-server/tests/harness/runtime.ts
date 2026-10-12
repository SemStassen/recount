import {
  Database,
  usersTable,
  workspaceMembersTable,
  workspacesTable,
} from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Effect, Layer } from "effect";

import type {
  UserFixture,
  WorkspaceFixture,
  WorkspaceMemberFixture,
} from "../fixtures/workspace.ts";

/** Share infrastructure within an acquisition; rebuild authority-bound services per execution. */
export const makeRuntimeTestHarness = <
  DatabaseOut,
  DatabaseError,
  DatabaseIn,
  Services,
  ServiceError,
  ServiceIn,
>({
  database,
  workspaces,
  services,
}: {
  readonly database: Layer.Layer<DatabaseOut, DatabaseError, DatabaseIn>;
  readonly workspaces: ReadonlyArray<{
    readonly workspace: WorkspaceFixture;
    readonly members?: ReadonlyArray<WorkspaceMemberFixture>;
  }>;
  readonly services: Layer.Layer<Services, ServiceError, ServiceIn>;
}) => {
  const layer = Layer.effectDiscard(
    Effect.gen(function* () {
      const db = yield* Database;
      const users = new Map<string, UserFixture>();

      for (const { workspace, members = [] } of workspaces) {
        for (const { user, member } of members) {
          if (
            member.workspaceId !== workspace.id ||
            member.userId !== user.id
          ) {
            return yield* Effect.die(
              new Error(
                "Runtime test fixture has a mismatched Workspace membership"
              )
            );
          }

          const existing = users.get(user.id);

          if (
            existing &&
            (existing.fullName !== user.fullName ||
              existing.email !== user.email)
          ) {
            return yield* Effect.die(
              new Error(
                "Runtime test fixtures contain conflicting definitions of one User"
              )
            );
          }

          users.set(user.id, user);
        }
      }

      for (const user of users.values()) {
        yield* db.drizzle.insert(usersTable).values(user).execute();
      }

      for (const { workspace, members = [] } of workspaces) {
        yield* db.drizzle.insert(workspacesTable).values(workspace).execute();

        for (const { member } of members) {
          yield* db.drizzle
            .insert(workspaceMembersTable)
            .values(member)
            .execute();
        }
      }

      return yield* Effect.void;
    })
  ).pipe(Layer.provideMerge(database));

  return {
    layer,
    as: ({ actor }: WorkspaceMemberFixture) => {
      const actorLayer = Layer.fresh(services).pipe(
        Layer.provideMerge(Layer.succeed(WorkspaceActor, actor))
      );

      return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        effect.pipe(Effect.provide(actorLayer));
    },
  };
};

import {
  activitiesTable,
  clientsTable,
  Database,
  projectsTable,
  usersTable,
  workspaceMembersTable,
  workspacesTable,
} from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { DateTime, Effect, Layer, Match } from "effect";

import { Encryption } from "../../src/encryption/encryption.ts";
import { UserExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { WorkspaceExecutionLayer } from "../../src/execution/workspace-execution-layer.ts";
import type { ActivityFixture } from "../fixtures/activity.ts";
import type { ClientFixture } from "../fixtures/client.ts";
import type { ProjectFixture } from "../fixtures/project.ts";
import { makeUserActorFixture } from "../fixtures/user.ts";
import type { UserFixture } from "../fixtures/user.ts";
import type { WorkspaceMemberFixture } from "../fixtures/workspace-member.ts";
import type { WorkspaceFixture } from "../fixtures/workspace.ts";

type GivenFixture =
  | UserFixture
  | WorkspaceFixture
  | WorkspaceMemberFixture
  | ClientFixture
  | ProjectFixture
  | ActivityFixture;

// Parents before children, whatever order a test lists them in.
const insertionOrder = {
  User: 0,
  Workspace: 1,
  WorkspaceMember: 2,
  Client: 3,
  Project: 4,
  Activity: 5,
} satisfies Record<GivenFixture["_tag"], number>;

/**
 * Seed `given` into fresh storage on each acquisition, and run requests
 * through the production capability graph bound to one actor at a time.
 */
export const makeRuntimeTestHarness = ({
  given,
}: {
  readonly given: ReadonlyArray<GivenFixture>;
}) => {
  const seedLayer = Layer.effectDiscard(
    Effect.gen(function* () {
      const database = yield* Database;

      return yield* Effect.forEach(
        given.toSorted(
          (left, right) =>
            insertionOrder[left._tag] - insertionOrder[right._tag]
        ),
        Match.type<GivenFixture>().pipe(
          Match.tagsExhaustive({
            User: ({ id, fullName, email, emailVerified }) =>
              database.drizzle
                .insert(usersTable)
                .values({ id, fullName, email, emailVerified })
                .execute(),
            Workspace: ({ id, name, slug }) =>
              database.drizzle
                .insert(workspacesTable)
                .values({ id, name, slug })
                .execute(),
            WorkspaceMember: ({ member }) =>
              database.drizzle
                .insert(workspaceMembersTable)
                .values(member)
                .execute(),
            Client: ({ id, workspaceId, name, archivedAt }) =>
              database.drizzle
                .insert(clientsTable)
                .values({
                  id,
                  workspaceId,
                  name,
                  archivedAt: archivedAt && DateTime.toDateUtc(archivedAt),
                })
                .execute(),
            Project: ({
              id,
              workspaceId,
              clientId,
              name,
              isBillable,
              color,
              summary,
            }) =>
              database.drizzle
                .insert(projectsTable)
                .values({
                  id,
                  workspaceId,
                  clientId,
                  name,
                  isBillable,
                  color,
                  summary,
                })
                .execute(),
            Activity: ({ id, workspaceId, name, archivedAt }) =>
              database.drizzle
                .insert(activitiesTable)
                .values({
                  id,
                  workspaceId,
                  name,
                  archivedAt: archivedAt && DateTime.toDateUtc(archivedAt),
                })
                .execute(),
          })
        ),
        { discard: true }
      );
    })
  );

  return {
    /**
     * Fresh storage holding `given`. Mail and encryption fail fast: a test that
     * expects them provides its own `Mailer` or `Encryption` between
     * `harness.asMember(...)` and `Effect.provide(harness.layer)`.
     */
    layer: Layer.mergeAll(
      seedLayer.pipe(Layer.provideMerge(pgliteDatabaseLayer)),
      Layer.succeed(
        Mailer,
        Mailer.of({
          sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
          sendEmailVerificationOtp: () =>
            Effect.die(new Error("Unexpected verification OTP")),
          sendPasswordResetOtp: () =>
            Effect.die(new Error("Unexpected password reset OTP")),
          sendWorkspaceInvitation: () =>
            Effect.die(new Error("Unexpected workspace invitation")),
        })
      ),
      Layer.succeed(
        Encryption,
        Encryption.of({
          encrypt: () => Effect.die(new Error("Unexpected encryption")),
          decrypt: () => Effect.die(new Error("Unexpected decryption")),
        })
      )
    ),
    /** Run as a Workspace member, rebuilding actor-bound services per execution. */
    asMember: ({ user, actor }: WorkspaceMemberFixture) => {
      const actorLayer = Layer.fresh(WorkspaceExecutionLayer).pipe(
        Layer.provideMerge(
          Layer.mergeAll(
            Layer.succeed(WorkspaceActor, actor),
            Layer.succeed(UserActor, makeUserActorFixture(user))
          )
        )
      );

      return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        effect.pipe(Effect.provide(actorLayer));
    },
    /** Run as a signed-in User with no Workspace authority. */
    asUser: (user: UserFixture) => {
      const actorLayer = Layer.fresh(UserExecutionLayer).pipe(
        Layer.provideMerge(Layer.succeed(UserActor, makeUserActorFixture(user)))
      );

      return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        effect.pipe(Effect.provide(actorLayer));
    },
  };
};

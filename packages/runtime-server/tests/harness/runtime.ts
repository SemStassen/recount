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
import type { Activity } from "@recount/domain/activity";
import { ActivityRow } from "@recount/domain/activity/ports";
import type { Client } from "@recount/domain/client";
import { ClientRow } from "@recount/domain/client/ports";
import type { User } from "@recount/domain/identity";
import type { Project } from "@recount/domain/project";
import type { Workspace } from "@recount/domain/workspace";
import type { WorkspaceMember } from "@recount/domain/workspace-member";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Data, Effect, Layer, Schema } from "effect";

import { Encryption } from "../../src/encryption/encryption.ts";
import { UserExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { WorkspaceExecutionLayer } from "../../src/execution/workspace-execution-layer.ts";
import { makeUserActorFixture } from "../fixtures/user.ts";
import { makeWorkspaceActorFixture } from "../fixtures/workspace-member.ts";

/** Data that exists before a test acts; Workspace-scoped values name their Workspace. */
export type Given = Data.TaggedEnum<{
  User: { readonly user: User };
  Workspace: { readonly workspace: Workspace };
  WorkspaceMember: {
    readonly workspace: Workspace;
    readonly member: WorkspaceMember;
  };
  Client: { readonly workspace: Workspace; readonly client: Client };
  Project: { readonly workspace: Workspace; readonly project: Project };
  Activity: { readonly workspace: Workspace; readonly activity: Activity };
}>;

export const Given = Data.taggedEnum<Given>();

// Parents before children, whatever order a test lists them in.
const insertionOrder = {
  User: 0,
  Workspace: 1,
  WorkspaceMember: 2,
  Client: 3,
  Project: 4,
  Activity: 5,
} satisfies Record<Given["_tag"], number>;

/**
 * Seed `given` into fresh storage on each acquisition, and run requests
 * through the production capability graph bound to one actor at a time.
 */
export const makeRuntimeTestHarness = ({
  given,
}: {
  readonly given: ReadonlyArray<Given>;
}) => {
  const seedLayer = Layer.effectDiscard(
    Effect.gen(function* () {
      const database = yield* Database;

      return yield* Effect.forEach(
        given.toSorted(
          (left, right) =>
            insertionOrder[left._tag] - insertionOrder[right._tag]
        ),
        Given.$match({
          User: ({ user }) =>
            database.drizzle.insert(usersTable).values(user).execute(),
          Workspace: ({ workspace }) =>
            database.drizzle
              .insert(workspacesTable)
              .values(workspace)
              .execute(),
          WorkspaceMember: ({ workspace, member }) =>
            database.drizzle
              .insert(workspaceMembersTable)
              .values({ ...member, workspaceId: workspace.id })
              .execute(),
          Client: ({ workspace, client }) =>
            Schema.encodeEffect(ClientRow)(client).pipe(
              Effect.orDie,
              Effect.flatMap((row) =>
                database.drizzle
                  .insert(clientsTable)
                  .values({ ...row, workspaceId: workspace.id })
                  .execute()
              )
            ),
          Project: ({ workspace, project }) =>
            database.drizzle
              .insert(projectsTable)
              .values({ ...project, workspaceId: workspace.id })
              .execute(),
          Activity: ({ workspace, activity }) =>
            Schema.encodeEffect(ActivityRow)(activity).pipe(
              Effect.orDie,
              Effect.flatMap((row) =>
                database.drizzle
                  .insert(activitiesTable)
                  .values({ ...row, workspaceId: workspace.id })
                  .execute()
              )
            ),
        }),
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
    /** Run as a member listed in `given`, rebuilding actor-bound services per execution. */
    asMember: (member: WorkspaceMember) => {
      const placement = given
        .filter(Given.$is("WorkspaceMember"))
        .find((entry) => entry.member.id === member.id);

      const person = given
        .filter(Given.$is("User"))
        .find((entry) => entry.user.id === member.userId);

      const actorLayer = Layer.unwrap(
        Effect.gen(function* () {
          if (placement === undefined || person === undefined) {
            return yield* Effect.die(
              new Error(`Member ${member.id} and their User must be in given`)
            );
          }

          return Layer.fresh(WorkspaceExecutionLayer).pipe(
            Layer.provideMerge(
              Layer.mergeAll(
                Layer.succeed(
                  WorkspaceActor,
                  makeWorkspaceActorFixture({
                    workspace: placement.workspace,
                    member,
                  })
                ),
                Layer.succeed(UserActor, makeUserActorFixture(person.user))
              )
            )
          );
        })
      );

      return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        effect.pipe(Effect.provide(actorLayer));
    },
    /** Run as a signed-in User with no Workspace authority. */
    asUser: (user: User) => {
      const actorLayer = Layer.fresh(UserExecutionLayer).pipe(
        Layer.provideMerge(Layer.succeed(UserActor, makeUserActorFixture(user)))
      );

      return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        effect.pipe(Effect.provide(actorLayer));
    },
  };
};

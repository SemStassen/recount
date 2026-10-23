import { Database, usersTable, workspaceMembersTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { User } from "@recount/domain/identity";
import type { WorkspaceMember } from "@recount/domain/workspace-member";
import { UserActor, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { getTableConfig } from "drizzle-orm/pg-core";
import type { PgTable } from "drizzle-orm/pg-core";
import { Effect, Layer, Schema } from "effect";

import { Encryption } from "../../src/encryption/encryption.ts";
import { UserExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { WorkspaceExecutionLayer } from "../../src/execution/workspace-execution-layer.ts";
import type { Given } from "../fixtures/given.ts";
import { makeUserActorFixture } from "../fixtures/user.ts";

/**
 * Seed `given` into fresh storage on each acquisition, and run requests
 * through the production capability graph bound to one actor at a time.
 */
export const makeRuntimeTestHarness = ({
  given,
}: {
  readonly given: ReadonlyArray<Given>;
}) => {
  const tables = new Set(given.map((entry) => entry.table));

  // Parents before children, read from the schema's foreign keys, so no
  // entity needs registering here and listing order never matters.
  const insertionOrder: Array<PgTable> = [];

  const visit = (table: PgTable) => {
    if (insertionOrder.includes(table)) {
      return;
    }

    for (const foreignKey of getTableConfig(table).foreignKeys) {
      const parent = foreignKey.reference().foreignTable;

      if (parent !== table && tables.has(parent)) {
        visit(parent);
      }
    }

    insertionOrder.push(table);
  };

  for (const table of tables) {
    visit(table);
  }

  const seedLayer = Layer.effectDiscard(
    Effect.gen(function* () {
      const database = yield* Database;

      return yield* Effect.forEach(
        insertionOrder,
        (table) =>
          database.drizzle
            .insert(table)
            .values(
              given
                .filter((entry) => entry.table === table)
                .map((entry) => entry.row)
            )
            .execute(),
        { discard: true }
      );
    })
  );

  const rowOf = (table: PgTable, id: string) =>
    given.find(
      (entry) =>
        entry.table === table && "id" in entry.row && entry.row.id === id
    )?.row;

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
      const actorLayer = Layer.unwrap(
        Effect.gen(function* () {
          const { workspaceId } = yield* Schema.decodeUnknownEffect(
            Schema.Struct({ workspaceId: WorkspaceId })
          )(rowOf(workspaceMembersTable, member.id));

          const user = yield* Schema.decodeUnknownEffect(User)(
            rowOf(usersTable, member.userId)
          );

          return Layer.fresh(WorkspaceExecutionLayer).pipe(
            Layer.provideMerge(
              Layer.mergeAll(
                Layer.succeed(
                  WorkspaceActor,
                  WorkspaceActor.of({
                    workspaceId,
                    workspaceMemberId: member.id,
                    role: member.role,
                  })
                ),
                Layer.succeed(UserActor, makeUserActorFixture(user))
              )
            )
          );
        }).pipe(
          Effect.mapError(
            () =>
              new Error(`Member ${member.id} and their User must be in given`)
          ),
          Effect.orDie
        )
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

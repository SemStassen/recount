import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import type { User } from "@recount/domain/identity";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

import type { WorkspaceMemberSeed } from "../../seed/workspace-member.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import { UserExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { WorkspaceExecutionLayer } from "../../src/execution/workspace-execution-layer.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";

/** Mail that no test expects; a test that sends mail spreads this and replaces the method it expects. */
export const unexpectedMailer = Mailer.of({
  sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
  sendEmailVerificationOtp: () =>
    Effect.die(new Error("Unexpected verification OTP")),
  sendPasswordResetOtp: () =>
    Effect.die(new Error("Unexpected password reset OTP")),
  sendWorkspaceInvitation: () =>
    Effect.die(new Error("Unexpected workspace invitation")),
});

/**
 * Fresh storage per provide, for seeds and the actions under test. Mail and
 * encryption fail fast: a test that expects them provides its own `Mailer` or
 * `Encryption` before providing this layer.
 */
export const RuntimeTestLayer = Layer.mergeAll(
  pgliteDatabaseLayer,
  Layer.succeed(Mailer, unexpectedMailer),
  Layer.succeed(
    Encryption,
    Encryption.of({
      encrypt: () => Effect.die(new Error("Unexpected encryption")),
      decrypt: () => Effect.die(new Error("Unexpected decryption")),
    })
  )
);

/**
 * Run through the production capability graph as a seeded member. Each call
 * builds the graph afresh into the test's scope, so services bound with
 * `yield* ClientOperations.pipe(asMember(member))` live until the test ends.
 */
export const asMember = ({ user, actor }: WorkspaceMemberSeed) => {
  const actorLayer = Layer.fresh(WorkspaceExecutionLayer).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(WorkspaceActor, actor),
        Layer.succeed(UserActor, makeUserActor(user))
      )
    )
  );

  return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Layer.build(actorLayer).pipe(
      Effect.flatMap((context) => Effect.provide(effect, context))
    );
};

/** Run as a signed-in User with no Workspace authority, built into the test's scope like `asMember`. */
export const asUser = (user: User) => {
  const actorLayer = Layer.fresh(UserExecutionLayer).pipe(
    Layer.provideMerge(Layer.succeed(UserActor, makeUserActor(user)))
  );

  return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Layer.build(actorLayer).pipe(
      Effect.flatMap((context) => Effect.provide(effect, context))
    );
};

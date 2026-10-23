import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import type { User } from "@recount/domain/identity";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

import { Encryption } from "../../src/encryption/encryption.ts";
import { UserExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { WorkspaceExecutionLayer } from "../../src/execution/workspace-execution-layer.ts";
import { makeUserActor } from "../seed/user.ts";
import type { WorkspaceMemberSeed } from "../seed/workspace-member.ts";

/**
 * Fresh storage per provide, for seeds and the actions under test. Mail and
 * encryption fail fast: a test that expects them provides its own `Mailer` or
 * `Encryption` before providing this layer.
 */
export const RuntimeTestLayer = Layer.mergeAll(
  pgliteDatabaseLayer,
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
);

/** Run through the production capability graph as a seeded member, rebuilt per execution. */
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
    effect.pipe(Effect.provide(actorLayer));
};

/** Run as a signed-in User with no Workspace authority. */
export const asUser = (user: User) => {
  const actorLayer = Layer.fresh(UserExecutionLayer).pipe(
    Layer.provideMerge(Layer.succeed(UserActor, makeUserActor(user)))
  );

  return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(Effect.provide(actorLayer));
};

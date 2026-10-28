import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import type { User } from "@recount/domain/identity";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer, Option } from "effect";
import { HttpClient } from "effect/http";

import type { WorkspaceMemberSeed } from "../../seed/workspace-member.ts";
import { Encryption } from "../../src/encryption/encryption.ts";
import { userExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import { workspaceExecutionLayer } from "../../src/execution/workspace-execution-layer.ts";
import { FileStorage } from "../../src/file-storage/file-storage.ts";
import type { StoredFile } from "../../src/file-storage/file-storage.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";

/** A Mailer for tests that do not expect mail. A test that expects mail spreads it and replaces that method. */
export const unexpectedMailer = Mailer.of({
  sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
  sendEmailVerificationOtp: () =>
    Effect.die(new Error("Unexpected verification OTP")),
  sendPasswordResetOtp: () =>
    Effect.die(new Error("Unexpected password reset OTP")),
  sendWorkspaceInvitation: () =>
    Effect.die(new Error("Unexpected workspace invitation")),
  sendSupportMessage: () => Effect.die(new Error("Unexpected support message")),
});

const memoryFileStorageLayer = Layer.sync(FileStorage, () => {
  const files = new Map<string, StoredFile>();

  return FileStorage.of({
    put: (key, file) =>
      Effect.sync(() => {
        files.set(key, file);
      }),
    get: (key) => Effect.sync(() => Option.fromNullishOr(files.get(key))),
    delete: (key) =>
      Effect.sync(() => {
        files.delete(key);
      }),
  });
});

/**
 * Gives fresh database and file storage on each provide, for seeds and for the
 * actions under test. Mail, encryption and outgoing HTTP fail immediately. A test that
 * expects them provides its own `Mailer`, `Encryption` or `HttpClient` before
 * this layer.
 */
export const runtimeTestLayer = Layer.mergeAll(
  pgliteDatabaseLayer,
  memoryFileStorageLayer,
  Layer.succeed(Mailer, unexpectedMailer),
  Layer.succeed(
    Encryption,
    Encryption.of({
      encrypt: () => Effect.die(new Error("Unexpected encryption")),
      decrypt: () => Effect.die(new Error("Unexpected decryption")),
    })
  ),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.die(new Error(`Unexpected HTTP request to ${request.url}`))
    )
  )
);

/**
 * Runs through the production capability graph as a seeded member. Each call
 * builds a new graph in the test's scope. Services bound with
 * `yield* ClientOperations.pipe(asMember(member))` live until the test ends.
 */
export const asMember = ({ user, actor }: WorkspaceMemberSeed) => {
  const actorLayer = Layer.fresh(workspaceExecutionLayer).pipe(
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

/** Runs as a signed-in User with no Workspace authority. It builds into the test's scope, as `asMember` does. */
export const asUser = (user: User) => {
  const actorLayer = Layer.fresh(userExecutionLayer).pipe(
    Layer.provideMerge(Layer.succeed(UserActor, makeUserActor(user)))
  );

  return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Layer.build(actorLayer).pipe(
      Effect.flatMap((context) => Effect.provide(effect, context))
    );
};

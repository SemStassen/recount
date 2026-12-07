import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import { postgresDatabaseLayer } from "@recount/db/tests/harness/postgres";
import {
  isSyncCommand,
  makeCommandEnvelope,
  workspaceCommandsByTag,
} from "@recount/domain/command";
import type {
  CommandEnvelopeOf,
  CommandRejectionOf,
  CommandResultOf,
  WorkspaceCommand,
} from "@recount/domain/command";
import type { User } from "@recount/domain/identity";
import { UserActor, WorkspaceActor } from "@recount/kernel";
import type {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { DateTime, Effect, Layer, Schema } from "effect";
import { HttpClient } from "effect/http";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { WorkspaceCommandDispatcher } from "#command";
import { Encryption } from "#encryption";
import { FileStorage } from "#file-storage";
import { RateLimits } from "#rate-limits";

import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { userExecutionLayer } from "../../src/execution/user-execution-layer.ts";
import {
  statelessCapabilitiesLayer,
  workspaceExecutionLayer,
} from "../../src/execution/workspace-execution-layer.ts";
import { makeUserActor } from "../fixtures/user-actor.ts";

export const makeSignedUpload = (signedUploadUrl: string) =>
  DateTime.now.pipe(
    Effect.map((now) => ({
      signedUploadUrl,
      expiresAt: DateTime.add(now, { minutes: 5 }),
    }))
  );

/** A Mailer for tests that do not expect mail. A test that expects mail spreads it and replaces that method. */
export const unexpectedMailer = Mailer.of({
  sendSignInOtp: () => Effect.die(new Error("Unexpected sign-in OTP")),
  sendEmailVerificationOtp: () =>
    Effect.die(new Error("Unexpected verification OTP")),
  sendPasswordResetOtp: () =>
    Effect.die(new Error("Unexpected password reset OTP")),
  sendWorkspaceInvitation: () =>
    Effect.die(new Error("Unexpected workspace invitation")),
  sendWorkspaceMemberSuspended: () =>
    Effect.die(new Error("Unexpected workspace member suspension")),
  sendSupportMessage: () => Effect.die(new Error("Unexpected support message")),
});

/**
 * Mail, file storage, encryption, rate limits and outgoing HTTP, which die when a
 * test calls them. A test that expects one provides its own `Mailer`,
 * `FileStorage`, `Encryption`, `RateLimits` or `HttpClient` before the runtime layer.
 */
const unexpectedExternalServicesLayer = Layer.mergeAll(
  Layer.succeed(
    FileStorage,
    FileStorage.of({
      createSignedUploadUrl: () =>
        Effect.die(new Error("Unexpected file upload")),
      get: () => Effect.die(new Error("Unexpected file read")),
    })
  ),
  Layer.succeed(Mailer, unexpectedMailer),
  Layer.succeed(
    Encryption,
    Encryption.of({
      encrypt: () => Effect.die(new Error("Unexpected encryption")),
      decrypt: () => Effect.die(new Error("Unexpected decryption")),
    })
  ),
  Layer.succeed(
    RateLimits,
    RateLimits.of({
      allows: (name) => Effect.die(new Error(`Unexpected rate limit ${name}`)),
    })
  ),
  Layer.succeed(
    LinearApiClient,
    LinearApiClient.of(() => ({
      getOrganization: Effect.die(new Error("Unexpected Linear API request")),
      listActiveProjects: Effect.die(
        new Error("Unexpected Linear API request")
      ),
    }))
  ),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.die(new Error(`Unexpected HTTP request to ${request.url}`))
    )
  )
);

/** Gives fresh PGlite storage on each provide, for seeds and for the actions under test. */
export const pgliteRuntimeTestLayer = Layer.mergeAll(
  pgliteDatabaseLayer,
  unexpectedExternalServicesLayer
);

/**
 * `pgliteRuntimeTestLayer` on native PostgreSQL. PGlite has one connection, so use
 * this layer for a test that needs transactions at the same time, such as a
 * lock or a race.
 */
export const postgresRuntimeTestLayer = Layer.mergeAll(
  postgresDatabaseLayer,
  unexpectedExternalServicesLayer
);

/**
 * Runs through the production capability graph as a seeded Workspace Member. Each call
 * builds a new graph in the test's scope. Services bound with
 * `yield* ClientQueries.pipe(asWorkspaceMember(workspaceMember))` live until the test ends.
 */
export const asWorkspaceMember = ({ user, actor }: SeededWorkspaceMember) => {
  const actorLayer = Layer.fresh(
    Layer.mergeAll(workspaceExecutionLayer, userExecutionLayer).pipe(
      Layer.provide(statelessCapabilitiesLayer)
    )
  ).pipe(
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

type DeliveryError<Command extends WorkspaceCommand> =
  | CommandRejectionOf<Command>
  | WorkspaceAccessDeniedError
  | WorkspaceBusyError
  | IdempotencyConflictError
  | IdempotencyExpiredError;

/**
 * Delivers a Command of either lane under the envelope's key, as its RPC does: a Sync Command as a
 * push of one, whose rejection fails the delivery, and a Server-only Command as itself.
 */
export function deliverEnvelope<Command extends WorkspaceCommand>(
  dispatcher: WorkspaceCommandDispatcher["Service"],
  envelope: CommandEnvelopeOf<Command>
): Effect.Effect<CommandResultOf<Command>, DeliveryError<Command>>;
export function deliverEnvelope(
  dispatcher: WorkspaceCommandDispatcher["Service"],
  { idempotencyKey, command }: CommandEnvelopeOf<WorkspaceCommand>
): Effect.Effect<unknown, DeliveryError<WorkspaceCommand>> {
  if (!isSyncCommand(command)) {
    return dispatcher.dispatchServerOnly({ idempotencyKey, command });
  }

  return dispatcher
    .dispatchSyncGroup({ idempotencyKey, commands: [command] })
    .pipe(
      Effect.catchTag("command/GroupNotAppliedError", ({ error }) =>
        Effect.fail(error)
      ),
      Effect.flatMap(([applied]) =>
        Schema.decodeEffect(
          Schema.toCodecJson(workspaceCommandsByTag[command._tag].success)
        )(applied?.result ?? null).pipe(Effect.orDie)
      )
    );
}

/** Delivers an envelope as its RPC does. A retry delivers the same envelope again. */
export const deliverAsWorkspaceMember = (
  workspaceMember: SeededWorkspaceMember
) =>
  Effect.fnUntraced(function* <Command extends WorkspaceCommand>(
    envelope: CommandEnvelopeOf<Command>
  ) {
    return yield* deliverEnvelope(yield* WorkspaceCommandDispatcher, envelope);
  }, asWorkspaceMember(workspaceMember));

/** Runs a Command of either lane in a new envelope, as its RPC does, and returns its result. */
export const dispatchAsWorkspaceMember =
  (workspaceMember: SeededWorkspaceMember) =>
  <Command extends WorkspaceCommand>(command: Command) =>
    deliverAsWorkspaceMember(workspaceMember)(makeCommandEnvelope(command));

/** Runs as a signed-in User with no Workspace authority. It builds into the test's scope, as `asWorkspaceMember` does. */
export const asUser = (user: User) => {
  const actorLayer = Layer.fresh(userExecutionLayer).pipe(
    Layer.provideMerge(Layer.succeed(UserActor, makeUserActor(user)))
  );

  return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Layer.build(actorLayer).pipe(
      Effect.flatMap((context) => Effect.provide(effect, context))
    );
};

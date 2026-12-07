import type { SyncCommand } from "@recount/domain/command";
import { generateUuid, IdempotencyKey } from "@recount/kernel";
import { Array, Effect, Option, Schema } from "effect";

import { WorkspaceCommandDispatcher } from "#command";

export const idempotencyKeyParameter = Schema.optionalKey(
  IdempotencyKey.annotate({
    description:
      "Optional UUIDv7 idempotency key. Reuse the same key only when retrying the exact same write after a timeout or network failure; never reuse a key for a different write.",
  })
);

const resolveIdempotencyKey = (idempotencyKey?: IdempotencyKey) =>
  idempotencyKey ?? IdempotencyKey.make(generateUuid());

export const dispatchSingleSyncCommand = Effect.fnUntraced(function* <
  Rejection,
  Success extends Schema.Top & { readonly DecodingServices: never },
>(
  commandDefinition: {
    readonly rejection: Schema.Codec<Rejection, unknown>;
    readonly success: Success;
  },
  command: SyncCommand,
  idempotencyKey?: IdempotencyKey
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;
  const isRejection = Schema.is(commandDefinition.rejection);

  const results = yield* workspaceCommandDispatcher
    .dispatchSyncGroup({
      idempotencyKey: resolveIdempotencyKey(idempotencyKey),
      commands: [command],
    })
    .pipe(
      Effect.catchTag("command/GroupNotAppliedError", (grouped) =>
        isRejection(grouped.error)
          ? Effect.fail(grouped.error)
          : Effect.die(grouped.error)
      )
    );

  const first = yield* Array.head(results).pipe(
    Option.match({
      onNone: () =>
        Effect.die(new Error("Expected a result for dispatched command")),
      onSome: Effect.succeed,
    })
  );

  return yield* Schema.decodeEffect(
    Schema.toCodecJson(commandDefinition.success)
  )(first.result).pipe(Effect.orDie);
});

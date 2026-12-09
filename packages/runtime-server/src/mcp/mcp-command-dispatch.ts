import type { SyncCommand } from "@recount/domain/command";
import { generateUuid, IdempotencyKey } from "@recount/kernel";
import { Array, Effect, Option, Schema } from "effect";

import { WorkspaceCommandDispatcher } from "#command";

export const IdempotencyKeyParameter = Schema.optionalKey(
  IdempotencyKey.annotate({
    description:
      "Optional UUIDv7 idempotency key. Reuse the same key only when retrying the exact same write after a timeout or network failure; never reuse a key for a different write.",
  })
);

export const dispatchSyncCommand = Effect.fnUntraced(function* <
  Command extends SyncCommand,
  Rejection,
  Success extends Schema.Top & { readonly DecodingServices: never },
>(
  commandDefinition: {
    readonly Type: Command;
    readonly rejection: Schema.Codec<Rejection, unknown>;
    readonly success: Success;
  },
  command: NoInfer<Command>,
  idempotencyKey?: IdempotencyKey
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

  const results = yield* workspaceCommandDispatcher
    .dispatchSyncGroup({
      idempotencyKey: idempotencyKey ?? IdempotencyKey.make(generateUuid()),
      commands: [command],
    })
    .pipe(
      Effect.catchTag("command/GroupNotAppliedError", (grouped) =>
        Schema.is(commandDefinition.rejection)(grouped.error)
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

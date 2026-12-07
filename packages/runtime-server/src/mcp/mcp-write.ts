import type {
  CreateTimeEntryCommand,
  UpdateTimeEntryCommand,
} from "@recount/domain/time-entry";
import { IdempotencyKey } from "@recount/kernel";
import { Array, Effect, Option, Schema } from "effect";

import { WorkspaceCommandDispatcher } from "#command";

export const idempotencyKeyParameter = Schema.optionalKey(
  IdempotencyKey.annotate({
    description:
      "A new UUIDv7 for each write. The server refuses other formats, such as a UUIDv4. If you do not know if a write applied, for example after a timeout, send it again with the same input and the same idempotencyKey. The server applies the write once and returns its first result. A reused key returns that first result and ignores changed input, so never reuse a key for a different write. Without a key, the server makes one, and a retry can apply the write twice.",
  })
);

export const dispatchSingleSyncCommand = Effect.fnUntraced(function* <
  Rejection,
  Success extends Schema.Top & { readonly DecodingServices: never },
>(
  commandDefinition: {
    readonly rejection: Schema.Codec<Rejection, unknown>;
    readonly success: Success;
  },
  command: CreateTimeEntryCommand | UpdateTimeEntryCommand,
  idempotencyKey: IdempotencyKey
) {
  const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;
  const isRejection = Schema.is(commandDefinition.rejection);

  const results = yield* workspaceCommandDispatcher
    .dispatchSyncGroup({ idempotencyKey, commands: [command] })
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

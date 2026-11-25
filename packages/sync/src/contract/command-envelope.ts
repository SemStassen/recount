import { CommandId, generateUuid } from "@recount/kernel";
import { Effect, Schema } from "effect";

/**
 * Wraps a Sync Command with delivery identity. Whoever delivers the Command makes the envelope
 * once, so retries send the same `commandId` and the server applies it at most once.
 */
export const commandEnvelope = <Command extends Schema.Top>(command: Command) =>
  Schema.Struct({
    commandId: CommandId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => CommandId.make(generateUuid()))
      )
    ),
    command,
  });

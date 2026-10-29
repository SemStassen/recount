import { Effect, Schema } from "effect";

import { CommandId } from "./ids.ts";
import { generateUuid } from "./utils.ts";

/**
 * A Command that a client can push. The tag names it on the wire and in the Command Log, so it
 * never changes after a release. The client makes the `commandId`, so a retry is deduplicated.
 */
export const TaggedCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
>(
  tag: Tag,
  fields: Fields
) =>
  Schema.TaggedStruct(tag, {
    commandId: CommandId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => CommandId.make(generateUuid()))
      )
    ),
    ...fields,
  });

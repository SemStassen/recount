import { Effect, Schema } from "effect";

import { CommandId } from "./ids.ts";
import { generateUuid } from "./utils.ts";

/**
 * A Command that a client can push: an envelope around an `input`. The tag names the Command on
 * the wire and in the Command Log, so it never changes after a release. The client makes the
 * `commandId`, so a retry is deduplicated. `rejects` lists the errors the owning Operation can
 * refuse the Command with. Authorization is not listed, because every Command can be refused for
 * it.
 */
export const TaggedCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  options: { readonly rejects: Rejects }
) =>
  Object.assign(
    Schema.TaggedStruct(tag, {
      commandId: CommandId.pipe(
        Schema.withConstructorDefault(
          Effect.sync(() => CommandId.make(generateUuid()))
        )
      ),
      input: Schema.Struct(fields),
    }),
    { rejects: options.rejects }
  );

/** The declared rejections of a Command, as the error type an Operation fails with. */
export type CommandRejection<
  Command extends { readonly rejects: ReadonlyArray<Schema.Top> },
> = Command["rejects"][number]["Type"];

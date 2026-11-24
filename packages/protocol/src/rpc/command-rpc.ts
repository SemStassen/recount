import { Schema } from "effect";
import { Rpc } from "effect/rpc";

/**
 * The RPC that submits one Command. Its name is the Command's tag, its payload is the whole
 * Command and its error is the Command's rejections, so none of them can be spelled differently
 * here. Only what this surface answers is chosen per RPC.
 */
export const commandRpc = <
  const Tag extends string,
  const Command extends Schema.Top & {
    readonly tag: Tag;
    readonly rejections: ReadonlyArray<Schema.Top>;
  },
  Success extends Schema.Top,
>(
  command: Command & { readonly tag: Tag },
  success: Success
) =>
  Rpc.make<Tag, Command, Success, Schema.Union<Command["rejections"]>>(
    command.tag,
    { payload: command, success, error: Schema.Union(command.rejections) }
  );

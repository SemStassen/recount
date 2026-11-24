import type { UserCommandSchema } from "@recount/kernel";
import type { Schema } from "effect";
import { Rpc } from "effect/rpc";

/**
 * The RPC that submits one User Command: named by its tag, and declaring its success and errors.
 * A Workspace Command has no RPC of its own; it is delivered through `sync/push`.
 */
export const commandRpc = <
  const Tag extends string,
  Success extends Schema.Top,
  Error extends Schema.Top,
  Command extends UserCommandSchema & Schema.Top,
>(
  command: Command & {
    readonly tag: Tag;
    readonly success: Success;
    readonly error: Error;
  }
) =>
  Rpc.make<Tag, Command, Success, Error>(command.tag, {
    payload: command,
    success: command.success,
    error: command.error,
  });

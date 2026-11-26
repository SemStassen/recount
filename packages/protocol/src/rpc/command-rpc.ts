import type { CommandSchema, UserCommandSchema } from "@recount/kernel";
import type { Schema } from "effect";
import { Rpc } from "effect/rpc";

export const actionRpc = <
  const Tag extends string,
  Payload extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Payload &
    ((CommandSchema & { readonly lane: "action" }) | UserCommandSchema) & {
      readonly tag: Tag;
      readonly error: ErrorSchema;
      readonly success: Success;
    }
) =>
  Rpc.make(command.tag, {
    payload: command,
    success: command.success,
    error: command.error,
  });

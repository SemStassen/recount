import { commandEnvelopeOf } from "@recount/domain/command";
import type {
  UserCommandSchema,
  WorkspaceCommandSchema,
} from "@recount/kernel";
import type { Schema } from "effect";
import { Rpc } from "effect/rpc";

/** The RPC of one Action. Its payload is the envelope that carries the Command. */
export const workspaceActionRpc = <
  const Tag extends string,
  Command extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Command &
    WorkspaceCommandSchema & {
      readonly lane: "action";
      readonly tag: Tag;
      readonly error: ErrorSchema;
      readonly success: Success;
    }
) =>
  Rpc.make(command.tag, {
    payload: commandEnvelopeOf(command),
    success: command.success,
    error: command.error,
  });

/** The RPC of one User Command. A User Command has no Command Log, so its payload is the Command. */
export const userCommandRpc = <
  const Tag extends string,
  Command extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Command &
    UserCommandSchema & {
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

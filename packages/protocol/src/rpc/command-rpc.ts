import { commandEnvelopeOf } from "@recount/domain/command";
import type { WorkspaceCommandSchema } from "@recount/kernel";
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

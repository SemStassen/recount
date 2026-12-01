import { commandEnvelopeOf } from "@recount/domain/command";
import type { WorkspaceCommandSchema } from "@recount/kernel";
import type { Schema } from "effect";
import { Rpc } from "effect/rpc";

export const workspaceServerOnlyCommandRpc = <
  const Tag extends string,
  Command extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Command &
    WorkspaceCommandSchema & {
      readonly lane: "server-only";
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

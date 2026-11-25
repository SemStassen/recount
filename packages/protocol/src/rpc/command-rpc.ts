import {
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Schema } from "effect";
import { Rpc } from "effect/rpc";

export const commandRpc = <
  const Tag extends string,
  Payload extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Payload & { readonly tag: Tag; readonly error: ErrorSchema },
  success: Success
) =>
  Rpc.make(command.tag, {
    payload: command,
    success,
    error: command.error,
  });

export const workspaceActionRpc = <
  const Tag extends string,
  Payload extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Payload & { readonly tag: Tag; readonly error: ErrorSchema },
  success: Success
) =>
  Rpc.make(command.tag, {
    payload: command,
    success,
    error: Schema.Union([
      command.error,
      WorkspaceAccessDeniedError,
      WorkspaceBusyError,
    ]),
  });

export const transactionalUserCommandRpc = <
  const Tag extends string,
  Payload extends Schema.Top,
  ErrorSchema extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Payload & { readonly tag: Tag; readonly error: ErrorSchema },
  success: Success
) =>
  Rpc.make(command.tag, {
    payload: command,
    success,
    error: Schema.Union([command.error, WorkspaceBusyError]),
  });

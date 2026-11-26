import {
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import type { CommandSchema, UserCommandSchema } from "@recount/kernel";
import { Schema } from "effect";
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

export const workspaceActionRpc = <
  const Tag extends string,
  Payload extends Schema.Top,
  ErrorMember extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Payload &
    CommandSchema & {
      readonly tag: Tag;
      readonly lane: "action";
      readonly error: Schema.Union<ReadonlyArray<ErrorMember>>;
      readonly success: Success;
    }
) =>
  Rpc.make(command.tag, {
    payload: command,
    success: command.success,
    error: Schema.Union([
      ...command.error.members,
      WorkspaceAccessDeniedError,
      WorkspaceBusyError,
    ]),
  });

export const transactionalUserActionRpc = <
  const Tag extends string,
  Payload extends Schema.Top,
  ErrorMember extends Schema.Top,
  Success extends Schema.Top,
>(
  command: Payload &
    UserCommandSchema & {
      readonly tag: Tag;
      readonly error: Schema.Union<ReadonlyArray<ErrorMember>>;
      readonly success: Success;
    }
) =>
  Rpc.make(command.tag, {
    payload: command,
    success: command.success,
    error: Schema.Union([...command.error.members, WorkspaceBusyError]),
  });

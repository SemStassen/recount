import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import { AuthorizationError, hasPermission } from "./policy.ts";
import type { WorkspacePermission } from "./policy.ts";
import { generateUuid } from "./utils.ts";

/**
 * A Command run in a Workspace: an envelope around an `input`. Sync Commands are pushed by a
 * client; server-only Commands are made by their RPC handler. The tag names the Command on the
 * wire and in the Command Log, so it never changes after a release. The maker sets the
 * `commandId`, so a retry is deduplicated. `permission` is what the caller's Workspace Role must
 * grant, or null when every Workspace Member may run it. `rejects` lists every error the owning
 * Operation can refuse the Command with. It starts with `AuthorizationError` when a permission
 * or a policy can refuse the Command; a Command with a permission does not compile without it.
 */
export const TaggedCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Permission extends WorkspacePermission | null,
  const Rejects extends (Permission extends null
    ? ReadonlyArray<Schema.Top>
    : readonly [typeof AuthorizationError, ...ReadonlyArray<Schema.Top>]),
>(
  tag: Tag,
  fields: Fields,
  options: { readonly permission: Permission; readonly rejects: Rejects }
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
    options
  );

export type CommandRejection<
  Command extends { readonly rejects: ReadonlyArray<Schema.Top> },
> = Command["rejects"][number]["Type"];

interface CommandSchema {
  readonly Type: { readonly _tag: string };
  readonly permission: WorkspacePermission | null;
  readonly rejects: ReadonlyArray<Schema.Top>;
}

const CommandOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/CommandOperation"
);

/**
 * The Operation that runs one Command. Only `makeCommandOperation` builds one, so an Operation
 * typed with it always checks the Command's permission, whoever calls it.
 */
export interface CommandOperation<Command extends CommandSchema, A> {
  (command: Command["Type"]): Effect.Effect<A, CommandRejection<Command>>;
  readonly [CommandOperationTypeId]: Command;
}

export function makeCommandOperation<
  Command extends CommandSchema & { readonly permission: null },
  A,
  E,
>(
  command: Command,
  actor: WorkspaceActorShape,
  run: (command: Command["Type"]) => Effect.Effect<A, E>
): CommandOperationOf<Command, A, E>;
export function makeCommandOperation<
  Command extends CommandSchema & { readonly permission: WorkspacePermission },
  A,
  E,
>(
  command: Command,
  actor: WorkspaceActorShape,
  run: (command: Command["Type"]) => Effect.Effect<A, E>
): CommandOperationOf<Command, A, E | AuthorizationError>;
export function makeCommandOperation<Command extends CommandSchema, A, E>(
  command: Command,
  actor: WorkspaceActorShape,
  run: (command: Command["Type"]) => Effect.Effect<A, E>
): CommandOperationOf<Command, A, E | AuthorizationError> {
  const { permission } = command;

  return Object.assign(
    (input: Command["Type"]) =>
      permission === null || hasPermission(actor.role, permission)
        ? run(input)
        : Effect.fail(new AuthorizationError()),
    { [CommandOperationTypeId]: command }
  );
}

type CommandOperationOf<Command extends CommandSchema, A, E> = ((
  command: Command["Type"]
) => Effect.Effect<A, E>) & { readonly [CommandOperationTypeId]: Command };

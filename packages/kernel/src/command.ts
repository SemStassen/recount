import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import { AuthorizationError, hasPermission } from "./policy.ts";
import type { WorkspacePermission } from "./policy.ts";
import { generateUuid } from "./utils.ts";

const makeTaggedCommandSchema = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
>(
  tag: Tag,
  fields: Fields
) =>
  Schema.TaggedStruct(tag, {
    commandId: CommandId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => CommandId.make(generateUuid()))
      )
    ),
    input: Schema.Struct(fields),
  });

type TaggedCommandSchema<
  Tag extends string,
  Fields extends Schema.Struct.Fields,
> = ReturnType<typeof makeTaggedCommandSchema<Tag, Fields>>;

/**
 * A Command run in a Workspace: an envelope around an `input`. Sync Commands are pushed by a
 * client; server-only Commands are made by their RPC handler. The tag names the Command on the
 * wire and in the Command Log, so it never changes after a release. The maker sets the
 * `commandId`, so a retry is deduplicated. `permission` is what the caller's Workspace Role must
 * grant, or null when every Workspace Member may run it. `rejects` lists every error the owning
 * Operation can refuse the Command with. A permission adds `AuthorizationError` to them; a
 * Command without one lists it only when a policy can refuse it.
 */
export function TaggedCommand<
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  options: { readonly permission: null; readonly rejects: Rejects }
): TaggedCommandSchema<Tag, Fields> & {
  readonly permission: null;
  readonly rejects: Rejects;
};
export function TaggedCommand<
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Permission extends WorkspacePermission,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  options: { readonly permission: Permission; readonly rejects: Rejects }
): TaggedCommandSchema<Tag, Fields> & {
  readonly permission: Permission;
  readonly rejects: readonly [typeof AuthorizationError, ...Rejects];
};
export function TaggedCommand<
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
>(
  tag: Tag,
  fields: Fields,
  {
    permission,
    rejects,
  }: {
    readonly permission: WorkspacePermission | null;
    readonly rejects: ReadonlyArray<Schema.Top>;
  }
) {
  return Object.assign(makeTaggedCommandSchema(tag, fields), {
    permission,
    rejects: permission === null ? rejects : [AuthorizationError, ...rejects],
  });
}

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

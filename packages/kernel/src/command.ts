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
 * Operation can refuse the Command with; `AuthorizationError` is always one of them.
 */
export const TaggedCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Permission extends WorkspacePermission | null,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  {
    permission,
    rejects,
  }: { readonly permission: Permission; readonly rejects: Rejects }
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
    {
      permission,
      rejects: [AuthorizationError, ...rejects],
    }
  );

/** Names `AuthorizationError` itself, so `makeCommandOperation` can refuse any Command in its types. */
export type CommandRejection<
  Command extends { readonly rejects: ReadonlyArray<Schema.Top> },
> = AuthorizationError | Command["rejects"][number]["Type"];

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

export const makeCommandOperation = <Command extends CommandSchema, A>(
  command: Command,
  actor: WorkspaceActorShape,
  run: (command: Command["Type"]) => Effect.Effect<A, CommandRejection<Command>>
): CommandOperation<Command, A> =>
  Object.assign(
    (input: Command["Type"]) =>
      command.permission === null ||
      hasPermission(actor.role, command.permission)
        ? run(input)
        : Effect.fail(
            new AuthorizationError({ permission: command.permission })
          ),
    { [CommandOperationTypeId]: command }
  );

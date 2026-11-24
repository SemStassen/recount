import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import type { CommandAccess, WorkspacePermission } from "./permission.ts";
import { generateUuid } from "./utils.ts";

const WorkspaceCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceCommand"
);

/**
 * A Command run in a Workspace: an envelope around an `input`. Sync Commands are pushed by a
 * client; server-only Commands are made by their RPC handler. The tag names the Command on the
 * wire and in the Command Log, so it never changes after a release. The maker sets the
 * `commandId`, so a retry is deduplicated. `access` says who may run the Command; `rejects` lists
 * every error the owning Operation can refuse it with. `rejections` holds both, so an RPC declares
 * exactly these.
 */
export const WorkspaceCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Access extends CommandAccess<
    ReadonlyArray<WorkspacePermission>,
    ReadonlyArray<Schema.Top>
  >,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  { access, rejects }: { readonly access: Access; readonly rejects: Rejects }
) => {
  const rejections: ReadonlyArray<Access["rejects"][number] | Rejects[number]> =
    [...access.rejects, ...rejects];

  return Object.assign(
    Schema.TaggedStruct(tag, {
      commandId: CommandId.pipe(
        Schema.withConstructorDefault(
          Effect.sync(() => CommandId.make(generateUuid()))
        )
      ),
      input: Schema.Struct(fields),
    }),
    { [WorkspaceCommandTypeId]: true as const, access, rejects, rejections }
  );
};

/** A Command made by `WorkspaceCommand`; a hand-written object with `access` does not fit it. */
export interface CommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
> {
  readonly [WorkspaceCommandTypeId]: true;
  readonly Type: { readonly _tag: string };
  readonly access: CommandAccess<
    ReadonlyArray<WorkspacePermission>,
    AccessRejects
  >;
  readonly rejects: Rejects;
}

/** Every error a Command can be refused with: by its access, or by its Operation. */
export type CommandRejection<Command extends CommandSchema> =
  | Command["access"]["rejects"][number]["Type"]
  | Command["rejects"][number]["Type"];

/**
 * A Command a User runs outside any Workspace, such as creating one. It has no access rule and
 * never enters the Command Log; `rejections` lists every error its Operation can refuse it with.
 */
export const UserCommand = <
  const Fields extends Schema.Struct.Fields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  fields: Fields,
  { rejects }: { readonly rejects: Rejects }
) =>
  Object.assign(Schema.Struct({ input: Schema.Struct(fields) }), {
    rejections: rejects,
  });

const CommandOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/CommandOperation"
);

/**
 * The Operation that runs one Command. Only `makeCommandOperation` builds one, so an Operation
 * typed with it always checks the Command's access, whoever calls it.
 */
export interface CommandOperation<Command extends CommandSchema, A> {
  (command: Command["Type"]): Effect.Effect<A, CommandRejection<Command>>;
  readonly [CommandOperationTypeId]: Command;
}

/**
 * `AccessRejects` and `Rejects` are inferred next to `Command`, so the two sources of a rejection
 * keep their exact types inside the body; indexing `Command` alone would widen them to `unknown`.
 */
export const makeCommandOperation = <
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends CommandSchema<AccessRejects, Rejects>,
  A,
>(
  command: Command & CommandSchema<AccessRejects, Rejects>,
  actor: WorkspaceActorShape,
  run: (command: Command["Type"]) => Effect.Effect<A, Rejects[number]["Type"]>
): CommandOperation<Command, A> =>
  Object.assign(
    (
      input: Command["Type"]
    ): Effect.Effect<
      A,
      AccessRejects[number]["Type"] | Rejects[number]["Type"]
    > => command.access.authorize(actor).pipe(Effect.andThen(() => run(input))),
    { [CommandOperationTypeId]: command }
  );

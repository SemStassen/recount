import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import type { CommandAccess, WorkspacePermission } from "./permission.ts";
import { generateUuid } from "./utils.ts";

const WorkspaceCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceCommand"
);

// Defaults run where the Command is made: on the client, or in the coordinator that dispatches it.
const commandEnvelope = <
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

/**
 * A Command run in a Workspace: an envelope around an `input`. Whoever causes it makes it, so
 * generated ids and the `commandId` are set once and a retry is deduplicated; the server only
 * decodes it. The tag names the Command on the wire, as its RPC and in the Command Log, so it
 * never changes after a release. `access` says who may run the Command; `rejects` lists every
 * error the owning Operation can refuse it with. `rejections` holds both, so an RPC declares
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

  return Object.assign(commandEnvelope(tag, fields), {
    [WorkspaceCommandTypeId]: true as const,
    tag,
    access,
    rejects,
    rejections,
  });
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
 * A Command a User runs outside any Workspace, such as creating one. It has the same envelope as
 * a `WorkspaceCommand`, but no access rule, and never enters the Command Log; `rejections` lists
 * every error its Operation can refuse it with.
 */
export const UserCommand = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  { rejects }: { readonly rejects: Rejects }
) => Object.assign(commandEnvelope(tag, fields), { tag, rejections: rejects });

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

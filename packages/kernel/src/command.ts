import { Effect, Schema } from "effect";

import { WorkspaceActor } from "./actors.ts";
import { CommandId } from "./ids.ts";
import type { CommandAccess, WorkspacePermission } from "./permission.ts";
import { Transaction } from "./transaction.ts";
import { generateUuid } from "./utils.ts";

/**
 * A Command run in a Workspace: an envelope around an `input`. Sync Commands are pushed by a
 * client; server-only Commands are made by their RPC handler. The tag names the Command on the
 * wire and in the Command Log, so it never changes after a release. The maker sets the
 * `commandId`, so a retry is deduplicated. `access` says who may run the Command; `rejects` lists
 * every error the owning Operation can refuse it with. Together they are the Command's rejections.
 */
const TaggedCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/TaggedCommand"
);

export const TaggedCommand = <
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
    { [TaggedCommandTypeId]: true as const, access, rejects }
  );

/** A Command made by `TaggedCommand`; a hand-written object with `access` does not fit it. */
export interface CommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
> {
  readonly [TaggedCommandTypeId]: true;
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

/** The schemas behind `CommandRejection`, for the wire. */
export const commandRejections = <Command extends CommandSchema>(
  command: Command
): ReadonlyArray<
  Command["access"]["rejects"][number] | Command["rejects"][number]
> => [...command.access.rejects, ...command.rejects];

const CommandOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/CommandOperation"
);

/**
 * The Operation that runs one Command. Only the two makers below build one, so an Operation
 * typed with it always checks the Command's access, whoever calls it.
 */
export interface CommandOperation<Command extends CommandSchema, A> {
  (command: Command["Type"]): Effect.Effect<A, CommandRejection<Command>>;
  readonly [CommandOperationTypeId]: Command;
}

/**
 * For an Operation that calls a service outside the database, such as a mailer or an Import
 * Source. Holding a transaction open across that call would keep a connection and its locks for
 * as long as the service takes, so the Operation runs only its database work in `Transaction.run`.
 *
 * `AccessRejects` and `Rejects` are inferred next to `Command`, so the two sources of a rejection
 * keep their exact types inside the body; indexing `Command` alone would widen them to `unknown`.
 */
export const makeCommandOperationWithoutTransaction = Effect.fnUntraced(
  function* <
    Command extends CommandSchema<AccessRejects, Rejects>,
    AccessRejects extends ReadonlyArray<Schema.Top>,
    Rejects extends ReadonlyArray<Schema.Top>,
    A,
  >(
    command: Command & CommandSchema<AccessRejects, Rejects>,
    run: (command: Command["Type"]) => Effect.Effect<A, Rejects[number]["Type"]>
  ) {
    const workspaceActor = yield* WorkspaceActor;

    const operation: CommandOperation<Command, A> = Object.assign(
      (
        input: Command["Type"]
      ): Effect.Effect<
        A,
        AccessRejects[number]["Type"] | Rejects[number]["Type"]
      > =>
        command.access
          .authorize(workspaceActor)
          .pipe(Effect.andThen(() => run(input))),
      { [CommandOperationTypeId]: command }
    );

    return operation;
  }
);

export const makeCommandOperationWithTransaction = Effect.fnUntraced(function* <
  Command extends CommandSchema<AccessRejects, Rejects>,
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  A,
>(
  command: Command & CommandSchema<AccessRejects, Rejects>,
  run: (command: Command["Type"]) => Effect.Effect<A, Rejects[number]["Type"]>
) {
  const transaction = yield* Transaction;

  return yield* makeCommandOperationWithoutTransaction(
    command,
    Effect.fnUntraced(function* (input: Command["Type"]) {
      return yield* transaction.run(run(input));
    })
  );
});

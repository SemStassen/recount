import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import { AuthorizationError, requirePermission } from "./permission.ts";
import type { WorkspacePermission } from "./permission.ts";
import { generateUuid } from "./utils.ts";

const CommandTypeId: unique symbol = Symbol.for("@recount/kernel/Command");

/**
 * A Command is its tag and its own fields. The builders refuse a field named `_tag`, which would
 * collide with the tag, and one named `id`: a Command names each id for its entity, such as
 * `activityId`, so it is never read as the Command's own id.
 */
type CommandFields = Schema.Struct.Fields & {
  readonly _tag?: never;
  readonly id?: never;
};

/** Every Workspace Command can be refused by `AuthorizationError`, so `rejects` never lists it. */
type WithoutAuthorization<Rejects extends ReadonlyArray<Schema.Top>> = {
  readonly [
    Index in keyof Rejects
  ]: Rejects[Index] extends typeof AuthorizationError ? never : Rejects[Index];
};

const makeWorkspaceCommand = <
  const Tag extends string,
  const Fields extends CommandFields,
  const Access extends ReadonlyArray<WorkspacePermission>,
  const Rejects extends ReadonlyArray<Schema.Top>,
  Success extends Schema.Top,
>(
  tag: Tag,
  fields: Fields,
  access: Access,
  rejects: Rejects,
  success: Success
) => {
  const errors: readonly [typeof AuthorizationError, ...Rejects] = [
    AuthorizationError,
    ...rejects,
  ];

  return Object.assign(Schema.TaggedStruct(tag, fields), {
    [CommandTypeId]: "workspace" as const,
    tag,
    access,
    success,
    error: Schema.Union(errors),
  });
};

/**
 * A Command run in a Workspace. Whoever causes it makes it, so generated ids are set once and the
 * server only decodes it. The tag names the Command in RPCs and in the Command Log, so it never
 * changes after a release. `access` lists the permissions a Member needs to run it; `rejects`
 * lists every other error its Operation can refuse it with. `success` is only what the server
 * makes and the caller cannot know, such as a signed upload URL, so most Commands omit it.
 */
export function WorkspaceCommand<
  const Tag extends string,
  const Fields extends CommandFields,
  const Access extends ReadonlyArray<WorkspacePermission>,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  options: {
    readonly access: Access;
    readonly rejects: WithoutAuthorization<Rejects>;
  }
): ReturnType<
  typeof makeWorkspaceCommand<Tag, Fields, Access, Rejects, Schema.Void>
>;
export function WorkspaceCommand<
  const Tag extends string,
  const Fields extends CommandFields,
  const Access extends ReadonlyArray<WorkspacePermission>,
  const Rejects extends ReadonlyArray<Schema.Top>,
  Success extends Schema.Top,
>(
  tag: Tag,
  fields: Fields,
  options: {
    readonly access: Access;
    readonly rejects: WithoutAuthorization<Rejects>;
    readonly success: Success;
  }
): ReturnType<
  typeof makeWorkspaceCommand<Tag, Fields, Access, Rejects, Success>
>;
export function WorkspaceCommand<
  const Tag extends string,
  const Fields extends CommandFields,
  const Access extends ReadonlyArray<WorkspacePermission>,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  {
    access,
    rejects,
    success = Schema.Void,
  }: {
    readonly access: Access;
    readonly rejects: Rejects;
    readonly success?: Schema.Top;
  }
) {
  return makeWorkspaceCommand(tag, fields, access, rejects, success);
}

const makeUserCommand = <
  const Tag extends string,
  const Fields extends CommandFields,
  const Rejects extends ReadonlyArray<Schema.Top>,
  Success extends Schema.Top,
>(
  tag: Tag,
  fields: Fields,
  rejects: Rejects,
  success: Success
) =>
  Object.assign(Schema.TaggedStruct(tag, fields), {
    [CommandTypeId]: "user" as const,
    tag,
    success,
    error: Schema.Union(rejects),
  });

/**
 * A Command a User runs outside any Workspace, such as creating one. It has no access rule,
 * because the User is the authority, and never enters the Command Log.
 */
export function UserCommand<
  const Tag extends string,
  const Fields extends CommandFields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  options: { readonly rejects: Rejects }
): ReturnType<typeof makeUserCommand<Tag, Fields, Rejects, Schema.Void>>;
export function UserCommand<
  const Tag extends string,
  const Fields extends CommandFields,
  const Rejects extends ReadonlyArray<Schema.Top>,
  Success extends Schema.Top,
>(
  tag: Tag,
  fields: Fields,
  options: { readonly rejects: Rejects; readonly success: Success }
): ReturnType<typeof makeUserCommand<Tag, Fields, Rejects, Success>>;
export function UserCommand<
  const Tag extends string,
  const Fields extends CommandFields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  {
    rejects,
    success = Schema.Void,
  }: { readonly rejects: Rejects; readonly success?: Schema.Top }
) {
  return makeUserCommand(tag, fields, rejects, success);
}

interface CommandSchema {
  readonly Type: { readonly _tag: string };
  readonly tag: string;
  readonly success: Schema.Top;
  readonly error: Schema.Top;
}

/** A Command made by `WorkspaceCommand`; a hand-written object with `access` does not fit it. */
export interface WorkspaceCommandSchema extends CommandSchema {
  readonly [CommandTypeId]: "workspace";
  readonly access: ReadonlyArray<WorkspacePermission>;
}

/** A Command made by `UserCommand`. */
export interface UserCommandSchema extends CommandSchema {
  readonly [CommandTypeId]: "user";
}

/**
 * How Sync delivers a Command and the Command Log stores it. Whoever delivers the Command makes
 * the envelope once, so a retry carries the same `commandId` and the server applies it once.
 */
export const commandEnvelope = <Command extends Schema.Top>(command: Command) =>
  Schema.Struct({
    commandId: CommandId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => CommandId.make(generateUuid()))
      )
    ),
    command,
  });

/** A delivered Command, typed by the Command it carries. */
export interface CommandEnvelope<Command> {
  readonly commandId: CommandId;
  readonly command: Command;
}

/** Puts a Command in an envelope with a new Command id, keeping the Command's own type. */
export const makeCommandEnvelope = <Command>(
  command: Command
): CommandEnvelope<Command> => ({
  commandId: CommandId.make(generateUuid()),
  command,
});

/** The Operation that runs a User Command. There is no access to check, so a type is enough. */
export type UserCommandOperation<Command extends UserCommandSchema> = (
  command: Command["Type"]
) => Effect.Effect<Command["success"]["Type"], Command["error"]["Type"]>;

// `error` always holds `AuthorizationError`; naming it lets the access check fail with it.
type WorkspaceCommandEffect<Command extends WorkspaceCommandSchema> =
  Effect.Effect<
    Command["success"]["Type"],
    AuthorizationError | Command["error"]["Type"]
  >;

const CommandOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/CommandOperation"
);

/**
 * The Operation that runs one Workspace Command. Calling it checks access and does the work that
 * needs no transaction, then returns the work that `CommandDispatcher` runs inside the Command's
 * transaction. Only the two builders make one, so every Operation checks its Command's access.
 */
export interface CommandOperation<Command extends WorkspaceCommandSchema> {
  (
    command: Command["Type"]
  ): Effect.Effect<
    WorkspaceCommandEffect<Command>,
    AuthorizationError | Command["error"]["Type"]
  >;
  readonly [CommandOperationTypeId]: Command;
}

/**
 * `prepare` runs before the transaction and holds no lock, so provider calls go there. It returns
 * `apply`, the work that runs once for a Command id, inside the transaction. `prepare` runs again
 * when an earlier delivery of the Command did not commit.
 */
export const makePreparedCommandOperation = <
  Command extends WorkspaceCommandSchema,
>(
  command: Command,
  actor: WorkspaceActorShape,
  prepare: (
    command: Command["Type"]
  ) => Effect.Effect<
    () => WorkspaceCommandEffect<Command>,
    AuthorizationError | Command["error"]["Type"]
  >
): CommandOperation<Command> =>
  Object.assign(
    (input: Command["Type"]) =>
      Effect.forEach(
        command.access,
        (permission) => requirePermission(actor, permission),
        { concurrency: 1, discard: true }
      ).pipe(
        Effect.andThen(prepare(input)),
        Effect.map((apply) => apply())
      ),
    { [CommandOperationTypeId]: command }
  );

export const makeCommandOperation = <Command extends WorkspaceCommandSchema>(
  command: Command,
  actor: WorkspaceActorShape,
  apply: (command: Command["Type"]) => WorkspaceCommandEffect<Command>
): CommandOperation<Command> =>
  makePreparedCommandOperation(command, actor, (input) =>
    Effect.succeed(() => apply(input))
  );

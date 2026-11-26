import { Effect, Predicate, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import { WorkspaceAccessDeniedError } from "./permission.ts";
import type { CommandAccess, WorkspacePermission } from "./permission.ts";
import { WorkspaceBusyError } from "./transaction.ts";

const WorkspaceCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceCommand"
);

const UserCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/UserCommand"
);

/**
 * A Command is its tag and its own fields. The builders refuse a field named `_tag`, which would
 * collide with the tag, and one named `id`: a Command names each id for its entity, such as
 * `activityId`, so it is never read as the Command's own id.
 */
type CommandFields = Schema.Struct.Fields & {
  readonly _tag?: never;
  readonly id?: never;
};

type CommandLane = "sync" | "action";

/** A Command id that the Workspace already logged from another member or under another tag. */
export class CommandConflictError extends Schema.TaggedError<CommandConflictError>()(
  "command/CommandConflictError",
  { commandId: CommandId }
) {}

/**
 * A Command run in a Workspace. Whoever causes it makes it, so generated ids are set once and the
 * server only decodes it. The tag names the Command on the wire, as its RPC and in the Command
 * Log, so it never changes after a release. `lane` says whether it is a Sync Command or an Action.
 * `access` says who may run the Command; `rejects` lists every error the owning Operation can
 * refuse it with. `rejection` is both, and is what a Sync Command's Rejected outcome carries.
 * `error` adds the refusals of the dispatcher, a lost membership, a busy Workspace or a reused
 * Command id, and is what a caller of the Command can get, so its RPC declares exactly these.
 * `success` is what the Operation returns when the Command applies.
 */
export const WorkspaceCommand = <
  const Tag extends string,
  const Fields extends CommandFields,
  const Lane extends CommandLane,
  const Access extends CommandAccess<
    ReadonlyArray<WorkspacePermission>,
    ReadonlyArray<Schema.Top>
  >,
  const Rejects extends ReadonlyArray<Schema.Top>,
  Success extends Schema.Top,
>(
  tag: Tag,
  fields: Fields,
  {
    lane,
    access,
    rejects,
    success,
  }: {
    readonly lane: Lane;
    readonly access: Access;
    readonly rejects: Rejects;
    readonly success: Success;
  }
) => {
  const rejections: ReadonlyArray<Access["rejects"][number] | Rejects[number]> =
    [...new Set([...access.rejects, ...rejects])];

  const errors: ReadonlyArray<
    | Access["rejects"][number]
    | Rejects[number]
    | typeof WorkspaceAccessDeniedError
    | typeof WorkspaceBusyError
    | typeof CommandConflictError
  > = [
    ...new Set([
      ...rejections,
      WorkspaceAccessDeniedError,
      WorkspaceBusyError,
      CommandConflictError,
    ]),
  ];

  return Object.assign(Schema.TaggedStruct(tag, fields), {
    [WorkspaceCommandTypeId]: true as const,
    tag,
    lane,
    access,
    rejects,
    success,
    rejection: Schema.Union(rejections),
    error: Schema.Union(errors),
  });
};

/** A Command made by `WorkspaceCommand`; a hand-written object with `access` does not fit it. */
export interface WorkspaceCommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
> {
  readonly [WorkspaceCommandTypeId]: true;
  readonly tag: string;
  readonly lane: CommandLane;
  readonly success: Schema.Top;
  readonly Type: { readonly _tag: string };
  readonly access: CommandAccess<
    ReadonlyArray<WorkspacePermission>,
    AccessRejects
  >;
  readonly rejects: Rejects;
  readonly rejection: Schema.Union<
    ReadonlyArray<AccessRejects[number] | Rejects[number]>
  >;
  readonly error: Schema.Union<
    ReadonlyArray<
      | AccessRejects[number]
      | Rejects[number]
      | typeof WorkspaceAccessDeniedError
      | typeof WorkspaceBusyError
      | typeof CommandConflictError
    >
  >;
}

export interface UserCommandSchema<
  Rejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
> {
  readonly [UserCommandTypeId]: true;
  readonly tag: string;
  readonly success: Schema.Top;
  readonly Type: { readonly _tag: string };
  readonly error: Schema.Union<Rejects>;
}

/** The Commands of one module, each under its tag instead of its export name. */
export type CommandsByTag<
  Commands extends Record<string, { readonly tag: string }>,
> = {
  readonly [Name in keyof Commands as Commands[Name]["tag"]]: Commands[Name];
};

export const isWorkspaceCommand = (
  value: unknown
): value is WorkspaceCommandSchema =>
  Predicate.hasProperty(value, WorkspaceCommandTypeId);

export const isUserCommand = (value: unknown): value is UserCommandSchema =>
  Predicate.hasProperty(value, UserCommandTypeId);

/** Every error a Command can be refused with: by its access, or by its Operation. */
export type CommandRejection<Command extends WorkspaceCommandSchema> =
  | Command["access"]["rejects"][number]["Type"]
  | Command["rejects"][number]["Type"];

/**
 * A Command a User runs outside any Workspace, such as creating one. It has no access rule, because
 * the User is the authority, and never enters the Command Log; `error` lists every error its
 * Operation can refuse it with, and `success` is what the Operation returns.
 */
export const UserCommand = <
  const Tag extends string,
  const Fields extends CommandFields,
  const Rejects extends ReadonlyArray<Schema.Top>,
  Success extends Schema.Top,
>(
  tag: Tag,
  fields: Fields,
  { rejects, success }: { readonly rejects: Rejects; readonly success: Success }
) =>
  Object.assign(Schema.TaggedStruct(tag, fields), {
    [UserCommandTypeId]: true as const,
    tag,
    success,
    error: Schema.Union(rejects),
  });

const WorkspaceSyncOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceSyncOperation"
);

/**
 * The Operation that runs one Sync Command inside the dispatcher's transaction. Only
 * `makeWorkspaceSyncOperation` builds one, so an Operation typed with it always checks the
 * Command's access, whoever calls it, and traces a span named by the Command's tag.
 */
export interface WorkspaceSyncOperation<
  Command extends WorkspaceCommandSchema,
> {
  (
    command: Command["Type"]
  ): Effect.Effect<Command["success"]["Type"], CommandRejection<Command>>;
  readonly [WorkspaceSyncOperationTypeId]: Command;
}

/**
 * `AccessRejects` and `Rejects` are inferred next to `Command`, so the two sources of a rejection
 * keep their exact types inside the body; indexing `Command` alone would widen them to `unknown`.
 */
export const makeWorkspaceSyncOperation = <
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends WorkspaceCommandSchema<AccessRejects, Rejects>,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  actor: WorkspaceActorShape,
  run: (
    command: Command["Type"]
  ) => Effect.Effect<
    Command["success"]["Type"],
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): WorkspaceSyncOperation<Command> =>
  Object.assign(
    (
      input: Command["Type"]
    ): Effect.Effect<
      Command["success"]["Type"],
      AccessRejects[number]["Type"] | Rejects[number]["Type"]
    > =>
      Effect.gen(function* () {
        yield* command.access.authorize(actor);

        return yield* run(input);
      }).pipe(Effect.withSpan(command.tag)),
    { [WorkspaceSyncOperationTypeId]: command }
  );

/** The Operations of one module of Sync Commands, each under its Command's tag. */
export type WorkspaceSyncOperations<
  Commands extends Record<string, WorkspaceCommandSchema>,
> = {
  readonly [
    Name in keyof Commands as Commands[Name]["tag"]
  ]: WorkspaceSyncOperation<Commands[Name]>;
};

const UserOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/UserOperation"
);

/**
 * The Operation that runs one User Command. Only `makeUserOperation` builds one, so it
 * traces a span named by the Command's tag. A User Command has no access rule: the User is the
 * authority.
 */
export interface UserOperation<Command extends UserCommandSchema> {
  (
    command: Command["Type"]
  ): Effect.Effect<Command["success"]["Type"], Command["error"]["Type"]>;
  readonly [UserOperationTypeId]: Command;
}

/** `Rejects` is inferred next to `Command`, as in `makeWorkspaceSyncOperation`. */
export const makeUserOperation = <
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends UserCommandSchema<Rejects>,
>(
  command: Command & UserCommandSchema<Rejects>,
  run: (
    command: Command["Type"]
  ) => Effect.Effect<Command["success"]["Type"], Rejects[number]["Type"]>
): UserOperation<Command> =>
  Object.assign(
    (
      input: Command["Type"]
    ): Effect.Effect<Command["success"]["Type"], Rejects[number]["Type"]> =>
      run(input).pipe(Effect.withSpan(command.tag)),
    { [UserOperationTypeId]: command }
  );

/** The Operations of one module of User Commands, each under its Command's tag. */
export type UserOperations<Commands extends Record<string, UserCommandSchema>> =
  {
    readonly [Name in keyof Commands as Commands[Name]["tag"]]: UserOperation<
      Commands[Name]
    >;
  };

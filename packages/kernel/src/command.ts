import { Effect, Predicate, Schema } from "effect";

import { WorkspaceActor } from "./actors.ts";
import { IdempotencyKey } from "./ids.ts";
import { WorkspaceAccessDeniedError } from "./permission.ts";
import type { CommandAccess, WorkspacePermission } from "./permission.ts";
import { WorkspaceBusyError } from "./transaction.ts";

const WorkspaceCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceCommand"
);

/**
 * A Command is its tag and its own fields. The builder refuses a field named `_tag`, which would
 * collide with the tag, and one named `id`: a Command names each id for its entity, such as
 * `activityId`, so it is never read as the Command's own id.
 */
type CommandFields = Schema.Struct.Fields & {
  // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-type -- Forbids a caller-defined _tag field that would collide with Schema.TaggedStruct.
  readonly _tag?: never;
  readonly id?: never;
};

type CommandLane = "sync" | "action";

/** An idempotency key that the Workspace already recorded for another member or another operation. */
export class IdempotencyConflictError extends Schema.TaggedError<IdempotencyConflictError>()(
  "idempotency/IdempotencyConflictError",
  { idempotencyKey: IdempotencyKey }
) {}

/** An idempotency key whose stored response has passed its retention window. */
export class IdempotencyExpiredError extends Schema.TaggedError<IdempotencyExpiredError>()(
  "idempotency/IdempotencyExpiredError",
  { idempotencyKey: IdempotencyKey }
) {}

export type ResultUpcaster = (
  fromVersion: number,
  raw: Schema.Json | null
) => Schema.Json | null;

/**
 * A Command run in a Workspace. Whoever causes it makes it, so generated ids are set once and the
 * server only decodes it. The tag names the Command on the wire and as its RPC, so it never
 * changes after a release. `lane` says whether it is a Sync Command or an Action. `access` says
 * who may run the Command; `rejects` lists every error the owning Operation can refuse it with.
 * `rejection` is both, and is what a Sync Command's Rejected outcome carries. `error` adds the
 * refusals of the dispatcher, a lost membership, a busy Workspace, a conflicting idempotency key
 * or an expired idempotency key, and is what a caller of the Command can get, so its RPC declares
 * exactly these. `success` is what the Operation returns when the Command applies.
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
    resultVersion = 1,
    upcastResult,
  }: {
    readonly lane: Lane;
    readonly access: Access;
    readonly rejects: Rejects;
    readonly success: Success;
  } & (
    | {
        readonly resultVersion?: 1;
        readonly upcastResult?: undefined;
      }
    | {
        readonly resultVersion: number;
        readonly upcastResult: ResultUpcaster;
      }
  )
) => {
  const rejections: ReadonlyArray<Access["rejects"][number] | Rejects[number]> =
    [...new Set([...access.rejects, ...rejects])];

  const errors: ReadonlyArray<
    | Access["rejects"][number]
    | Rejects[number]
    | typeof WorkspaceAccessDeniedError
    | typeof WorkspaceBusyError
    | typeof IdempotencyConflictError
    | typeof IdempotencyExpiredError
  > = [
    ...new Set([
      ...rejections,
      WorkspaceAccessDeniedError,
      WorkspaceBusyError,
      IdempotencyConflictError,
      IdempotencyExpiredError,
    ]),
  ];

  return Object.assign(Schema.TaggedStruct(tag, fields), {
    [WorkspaceCommandTypeId]: true as const,
    tag,
    lane,
    access,
    rejects,
    success,
    resultVersion,
    upcastResult,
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
  readonly resultVersion: number;
  readonly upcastResult: ResultUpcaster | undefined;
  // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-type -- Structural constraint matching any WorkspaceCommand schema output.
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
      | typeof IdempotencyConflictError
      | typeof IdempotencyExpiredError
    >
  >;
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

/** Every error a Command can be refused with: by its access, or by its Operation. */
export type CommandRejection<Command extends WorkspaceCommandSchema> =
  | Command["access"]["rejects"][number]["Type"]
  | Command["rejects"][number]["Type"];

const WorkspaceSyncOperationTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceSyncOperation"
);

/**
 * The Operation that runs one Sync Command inside the dispatcher's transaction. Only
 * `makeWorkspaceSyncOperation` builds one, so an Operation typed with it always checks the
 * Command's access against the `WorkspaceActor` of its layer, whoever calls it, and traces a span
 * named `Operation.<tag>`.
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
export const makeWorkspaceSyncOperation = Effect.fnUntraced(function* <
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
  Command extends WorkspaceCommandSchema<AccessRejects, Rejects>,
>(
  command: Command & WorkspaceCommandSchema<AccessRejects, Rejects>,
  run: (
    command: Command["Type"]
  ) => Effect.fn.Return<
    Command["success"]["Type"],
    AccessRejects[number]["Type"] | Rejects[number]["Type"]
  >
): Effect.fn.Return<WorkspaceSyncOperation<Command>, never, WorkspaceActor> {
  const workspaceActor = yield* WorkspaceActor;

  return Object.assign(
    Effect.fn(`Operation.${command.tag}`)(function* (input: Command["Type"]) {
      yield* command.access.authorize(workspaceActor);

      return yield* run(input);
    }),
    { [WorkspaceSyncOperationTypeId]: command }
  );
});

/** The Operations of one module of Sync Commands, each under its Command's tag. */
export type WorkspaceSyncOperationsOf<
  Commands extends Record<string, WorkspaceCommandSchema>,
> = {
  readonly [
    Name in keyof Commands as Commands[Name]["tag"]
  ]: WorkspaceSyncOperation<Commands[Name]>;
};

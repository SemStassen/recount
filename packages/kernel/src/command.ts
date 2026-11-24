import { Effect, Option, Predicate, Schema } from "effect";

import { VerifiedWorkspaceActor } from "./actors.ts";
import type { WorkspaceActorShape } from "./actors.ts";
import type { CommandAccess, WorkspacePermission } from "./permission.ts";

const WorkspaceCommandTypeId: unique symbol = Symbol.for(
  "@recount/kernel/WorkspaceCommand"
);

const commandMetadataKey = "@recount/kernel/CommandMetadata";

export interface StoredCommandMetadata {
  readonly tag: string;
  readonly error: Schema.Top;
  readonly access?: CommandAccess<
    ReadonlyArray<WorkspacePermission>,
    ReadonlyArray<Schema.Top>
  >;
  readonly rejects?: ReadonlyArray<Schema.Top>;
}

const withCommandMetadataAst = (
  schema: Schema.Top,
  metadata: StoredCommandMetadata
) => ({
  ast: schema.annotate({ [commandMetadataKey]: metadata }).ast,
});

/**
 * A Command is its tag and its own fields. The builders refuse a field named `_tag`, which would
 * collide with the tag, and one named `id`: a Command names each id for its entity, such as
 * `activityId`, so it is never read as the Command's own id.
 */
type CommandFields = Schema.Struct.Fields & {
  readonly _tag?: never;
  readonly id?: never;
};

/**
 * A Command run in a Workspace. Whoever causes it makes it, so generated ids are set once and the
 * server only decodes it. The tag names the Command on the wire, as its RPC and in the Command
 * Log, so it never changes after a release. `access` says who may run the Command; `rejects`
 * lists every error the owning Operation can refuse it with. `error` is both, so an RPC declares
 * exactly these.
 */
export const WorkspaceCommand = <
  const Tag extends string,
  const Fields extends CommandFields,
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
  // Spreading the two lists would widen them to `Schema.Top`, so the union of both is named.
  const rejections: ReadonlyArray<Access["rejects"][number] | Rejects[number]> =
    [...access.rejects, ...rejects];

  const metadata = {
    [WorkspaceCommandTypeId]: true as const,
    tag,
    access,
    rejects,
    error: Schema.Union(rejections),
  };

  const BaseCommand = Schema.TaggedStruct(tag, fields);

  return Object.assign(
    BaseCommand,
    withCommandMetadataAst(BaseCommand, metadata),
    metadata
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
 * A Command a User runs outside any Workspace, such as creating one. It has no access rule, because
 * the User is the authority, and never enters the Command Log; `error` lists every error its
 * Operation can refuse it with.
 */
export const UserCommand = <
  const Tag extends string,
  const Fields extends CommandFields,
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  { rejects }: { readonly rejects: Rejects }
) => {
  const metadata = {
    tag,
    error: Schema.Union(rejects),
  };

  const BaseCommand = Schema.TaggedStruct(tag, fields);

  return Object.assign(
    BaseCommand,
    withCommandMetadataAst(BaseCommand, metadata),
    metadata
  );
};

const readMetadataFromAnnotations = (
  annotations: Schema.Annotations.Annotations | undefined
): StoredCommandMetadata | undefined => {
  const candidate = annotations?.[commandMetadataKey];

  if (
    Predicate.isObject(candidate) &&
    Predicate.hasProperty(candidate, "tag") &&
    Predicate.isString(candidate.tag) &&
    Predicate.hasProperty(candidate, "error") &&
    Schema.isSchema(candidate.error)
  ) {
    return {
      tag: candidate.tag,
      error: candidate.error,
    };
  }

  return undefined;
};

export const getCommandMetadata = (
  schema: Schema.Top
): StoredCommandMetadata | undefined =>
  readMetadataFromAnnotations(Schema.resolveAnnotations(schema)) ??
  readMetadataFromAnnotations(schema.ast.annotations);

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
  run: (
    command: Command["Type"]
  ) => Effect.Effect<A, AccessRejects[number]["Type"] | Rejects[number]["Type"]>
): CommandOperation<Command, A> =>
  Object.assign(
    (
      input: Command["Type"]
    ): Effect.Effect<
      A,
      AccessRejects[number]["Type"] | Rejects[number]["Type"]
    > =>
      Effect.gen(function* () {
        const effectiveActor = Option.getOrElse(
          yield* VerifiedWorkspaceActor,
          () => actor
        );

        yield* command.access.authorize(effectiveActor);

        return yield* run(input);
      }),
    { [CommandOperationTypeId]: command }
  );

import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { CommandId } from "./ids.ts";
import { membersWith } from "./permission.ts";
import type {
  AuthorizationError,
  CommandAccess,
  WorkspacePermission,
} from "./permission.ts";
import { generateUuid } from "./utils.ts";

/**
 * A Command run in a Workspace: an envelope around an `input`. Sync Commands are pushed by a
 * client; server-only Commands are made by their RPC handler. The tag names the Command on the
 * wire and in the Command Log, so it never changes after a release. The maker sets the
 * `commandId`, so a retry is deduplicated. `access` says who may run the Command; `rejects` lists
 * every error the owning Operation can refuse it with. Together they are the Command's rejections.
 */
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
    { access, rejects }
  );

interface CommandSchema<
  AccessRejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top> = ReadonlyArray<Schema.Top>,
> {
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
  Command extends CommandSchema<AccessRejects, Rejects>,
  AccessRejects extends ReadonlyArray<Schema.Top>,
  Rejects extends ReadonlyArray<Schema.Top>,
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

// A composition is not a part, so compositions never nest.
type PartSchema = CommandSchema & { readonly parts?: never };

/**
 * A Command whose Operation runs other Commands, its parts. Its access needs its own permissions
 * and those of every part, so a caller cannot do through it what they cannot do directly.
 */
export const TaggedComposition = <
  const Tag extends string,
  const Fields extends Schema.Struct.Fields,
  const Permissions extends readonly [
    WorkspacePermission,
    ...Array<WorkspacePermission>,
  ],
  const Parts extends readonly [PartSchema, ...Array<PartSchema>],
  const Rejects extends ReadonlyArray<Schema.Top>,
>(
  tag: Tag,
  fields: Fields,
  {
    access,
    parts,
    rejects,
  }: {
    readonly access: CommandAccess<
      Permissions,
      readonly [typeof AuthorizationError]
    >;
    readonly parts: Parts;
    readonly rejects: Rejects;
  }
) => {
  const ownPermissions = new Set<WorkspacePermission>(access.permissions);

  // Parts often share a permission with each other or with the composition, so each is named once.
  const partPermissions = new Set(
    parts
      .flatMap((part) => part.access.permissions)
      .filter((permission) => !ownPermissions.has(permission))
  );

  return Object.assign(
    TaggedCommand(tag, fields, {
      access: membersWith(...access.permissions, ...partPermissions),
      rejects,
    }),
    { parts }
  );
};

/**
 * How a composition runs each of its parts, keyed by tag. Its Operation runs parts through these,
 * so running a Command that is not a part, and so not in its access, does not compile.
 */
export type CompositionParts<
  Composition extends { readonly parts: ReadonlyArray<CommandSchema> },
> = {
  readonly [Part in Composition["parts"][number] as Part["Type"]["_tag"]]: (
    command: Part["Type"]
  ) => Effect.Effect<unknown, CommandRejection<Part>>;
};

import { CommandId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

export class UnknownRejection extends Schema.TaggedError<UnknownRejection>()(
  "sync/UnknownRejection",
  { tag: Schema.String }
) {}

export const CommandFailureReason = Schema.Literals(["conflict", "internal"]);

export type CommandFailureReason = typeof CommandFailureReason.Type;

export class CommandFailedError extends Schema.TaggedError<CommandFailedError>()(
  "sync/CommandFailedError",
  {
    commandId: CommandId,
    reason: CommandFailureReason,
  }
) {}

type TaggedErrorSchema = Schema.Top & {
  readonly Type: { readonly _tag: string };
};

const collectRejectionSchemas = <ErrorMember extends TaggedErrorSchema>(
  commands: ReadonlyArray<
    Schema.Top & {
      readonly error: {
        readonly members: ReadonlyArray<ErrorMember>;
      };
    }
  >
): ReadonlyArray<ErrorMember> => {
  const unique = new Set<ErrorMember>();

  for (const command of commands) {
    for (const member of command.error.members) {
      unique.add(member);
    }
  }

  return [...unique];
};

/**
 * Builds the `sync/push` outcome union for a set of Sync Commands. Known rejections dispatch by
 * `_tag`, and unrecognized future tags decode to `UnknownRejection` so rolling deploys never fail
 * batch decoding on older clients.
 */
export const makeCommandOutcome = <
  const Members extends ReadonlyArray<
    Schema.Top & {
      readonly error: {
        readonly members: ReadonlyArray<TaggedErrorSchema>;
      };
    }
  >,
>(
  commands: Members
) => {
  type KnownErrorSchema = Members[number]["error"]["members"][number];

  const knownSchemas: ReadonlyArray<KnownErrorSchema> =
    collectRejectionSchemas(commands);

  const KnownRejections = Schema.Union(knownSchemas).pipe(
    Schema.toTaggedUnion("_tag")
  );

  const knownTags = new Set<string>(Object.keys(KnownRejections.cases));

  const UnrecognizedRejection = Schema.StructWithRest(
    Schema.Struct({
      _tag: Schema.String.check(
        Schema.makeFilter((tag) => !knownTags.has(tag))
      ),
    }),
    [Schema.Record(Schema.String, Schema.Json)]
  ).pipe(
    Schema.decodeTo(
      Schema.toType(UnknownRejection),
      SchemaTransformation.transform({
        decode: (raw) => new UnknownRejection({ tag: raw._tag }),
        encode: (error) => ({ _tag: error.tag }),
      })
    )
  );

  return Schema.TaggedUnion({
    Applied: { commandId: CommandId },
    Duplicate: { commandId: CommandId },
    Rejected: {
      commandId: CommandId,
      error: Schema.Union([KnownRejections, UnrecognizedRejection]),
    },
    Failed: {
      commandId: CommandId,
      reason: CommandFailureReason,
    },
  });
};

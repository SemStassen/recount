import { commandEnvelopeOf } from "@recount/domain/command";
import { SyncCommand } from "@recount/domain/sync";
import type { SyncCommands, SyncCommandTag } from "@recount/domain/sync";
import {
  CommandId,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";

import { SessionRpcMiddleware, WorkspaceRpcMiddleware } from "./middleware.ts";

export class UnknownRejection extends Schema.TaggedError<UnknownRejection>()(
  "sync/UnknownRejection",
  { tag: Schema.String }
) {}

type SyncCommandErrorMember =
  (typeof SyncCommand.members)[number]["rejection"]["members"][number];

const collectKnownRejections = (): ReadonlyArray<SyncCommandErrorMember> => {
  const unique = new Set<SyncCommandErrorMember>();

  for (const command of SyncCommand.members) {
    for (const member of command.rejection.members) {
      unique.add(member);
    }
  }

  return [...unique];
};

const KnownRejections = Schema.Union(collectKnownRejections()).pipe(
  Schema.toTaggedUnion("_tag")
);

const knownTags = new Set<string>(Object.keys(KnownRejections.cases));

const UnrecognizedRejection = Schema.StructWithRest(
  Schema.Struct({
    _tag: Schema.String.check(Schema.makeFilter((tag) => !knownTags.has(tag))),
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

const Applied = Schema.TaggedStruct("Applied", { commandId: CommandId });

type AppliedOutcomeSchemas = {
  readonly [Tag in SyncCommandTag]: Schema.TaggedStruct<
    "Applied",
    {
      readonly commandId: typeof CommandId;
      readonly tag: Schema.Literal<Tag>;
      readonly result: SyncCommands[Tag]["success"];
    }
  >;
};

function appliedOutcomeSchemas(): AppliedOutcomeSchemas;
function appliedOutcomeSchemas(): Readonly<Record<string, Schema.Top>> {
  return Object.fromEntries(
    SyncCommand.members.map((command) => [
      command.tag,
      Schema.Struct({
        ...Applied.fields,
        tag: Schema.Literal(command.tag),
        result: command.success,
      }),
    ])
  );
}

interface AppliedOutcomeOf<Tag extends SyncCommandTag> {
  readonly _tag: "Applied";
  readonly commandId: CommandId;
  readonly tag: Tag;
  readonly result: SyncCommands[Tag]["success"]["Type"];
}

// Indexing a mapped type over the generic `Tag` gives the outcome of exactly that tag, so a caller
// with a union of tags gets the union of their outcomes.
type AppliedOutcome<Tag extends SyncCommandTag> = {
  readonly [Each in Tag]: AppliedOutcomeOf<Each>;
}[Tag];

export const makeAppliedOutcome = <Tag extends SyncCommandTag>(
  tag: Tag,
  commandId: CommandId,
  result: SyncCommands[Tag]["success"]["Type"]
): AppliedOutcome<Tag> => ({ ...Applied.make({ commandId }), tag, result });

/**
 * The outcome of a pushed Sync Command that did not apply. `NotApplied` answers every Command of a
 * group that another Command of the group stopped. Known rejections dispatch by `_tag`, and
 * unrecognized future tags decode to `UnknownRejection` so rolling deploys never fail the decoding
 * of a push response on older clients.
 */
export const UnappliedOutcome = Schema.TaggedUnion({
  Rejected: {
    commandId: CommandId,
    error: Schema.Union([KnownRejections, UnrecognizedRejection]),
  },
  Conflict: { commandId: CommandId },
  NotApplied: { commandId: CommandId },
});

/**
 * Outcome of one pushed Sync Command. `Applied` carries the Command's tag and its result, which
 * its `success` types, and a Command that was already applied answers `Applied` again.
 */
export const CommandOutcome = Schema.Union([
  Schema.Union(Object.values(appliedOutcomeSchemas())),
  UnappliedOutcome,
]);

export type CommandOutcome = typeof CommandOutcome.Type;

export const maxSyncPushCommands = 100;

/**
 * The write path for synced Workspace data. Each group of Sync Commands runs in one transaction,
 * in order, so its Commands apply all or none, and a group that does not apply does not stop the
 * groups after it. A push holds at most `maxSyncPushCommands` Commands across its groups.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({
      groups: Schema.Array(
        Schema.NonEmptyArray(commandEnvelopeOf(SyncCommand))
      ).check(
        Schema.makeFilter(
          (groups) => groups.flat().length <= maxSyncPushCommands,
          { message: `Expected at most ${maxSyncPushCommands} Commands` }
        )
      ),
    }),
    success: Schema.Array(CommandOutcome),
    error: Schema.Union([WorkspaceAccessDeniedError, WorkspaceBusyError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

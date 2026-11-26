import { commandEnvelopeOf } from "@recount/domain/command";
import { SyncCommand } from "@recount/domain/sync";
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

/**
 * Outcome of one pushed Sync Command. A Command that was already applied answers `Applied` again.
 * Known rejections dispatch by `_tag`, and unrecognized future tags decode to `UnknownRejection`
 * so rolling deploys never fail batch decoding on older clients.
 */
export const CommandOutcome = Schema.TaggedUnion({
  Applied: { commandId: CommandId },
  Rejected: {
    commandId: CommandId,
    error: Schema.Union([KnownRejections, UnrecognizedRejection]),
  },
  Conflict: { commandId: CommandId },
});

export type CommandOutcome = typeof CommandOutcome.Type;

export const maxSyncPushBatchSize = 100;

/**
 * The write path for synced Workspace data. Each Sync Command runs in its own transaction, in
 * order, so a rejected Command does not stop the Commands after it.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({
      commands: Schema.Array(commandEnvelopeOf(SyncCommand)).check(
        Schema.isMaxLength(maxSyncPushBatchSize)
      ),
    }),
    success: Schema.Array(CommandOutcome),
    error: Schema.Union([WorkspaceAccessDeniedError, WorkspaceBusyError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

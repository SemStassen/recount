import { commandEnvelopeOf, SyncCommand } from "@recount/domain/command";
import {
  CommandConflictError,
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

type KnownRejection =
  | (typeof SyncCommand.members)[number]["rejection"]["members"][number]
  | typeof CommandConflictError;

// A conflict stops a push as a rejection does, so a Rejected outcome carries it too.
const collectKnownRejections = (): ReadonlyArray<KnownRejection> => {
  const unique = new Set<KnownRejection>([CommandConflictError]);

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

/** A Command that applied, or was applied before, with its result as its `success` types it. */
const AppliedOutcome = Schema.Union(
  SyncCommand.members.map((command) =>
    Schema.Struct({
      ...Applied.fields,
      tag: Schema.Literal(command.tag),
      result: command.success,
    })
  )
);

type AppliedOutcome = typeof AppliedOutcome.Type;

export const makeAppliedOutcome = (
  tag: AppliedOutcome["tag"],
  commandId: CommandId,
  result: AppliedOutcome["result"]
): AppliedOutcome => ({ ...Applied.make({ commandId }), tag, result });

/**
 * The Command that stopped its push. An unrecognized future rejection tag decodes to
 * `UnknownRejection`, so a newer server never fails the decoding of a push response on an older
 * client.
 */
export const RejectedOutcome = Schema.TaggedStruct("Rejected", {
  commandId: CommandId,
  error: Schema.Union([KnownRejections, UnrecognizedRejection]),
});

/** Every other Command of a push that a Command stopped. */
export const NotAppliedOutcome = Schema.TaggedStruct("NotApplied", {
  commandId: CommandId,
});

export const CommandOutcome = Schema.Union([
  AppliedOutcome,
  RejectedOutcome,
  NotAppliedOutcome,
]);

export type CommandOutcome = typeof CommandOutcome.Type;

export const maxSyncPushCommands = 100;

/**
 * The write path for synced Workspace data. The Commands of one push run in one transaction, in
 * order, and apply all or none.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({
      commands: Schema.NonEmptyArray(commandEnvelopeOf(SyncCommand)).check(
        Schema.isMaxLength(maxSyncPushCommands),
        Schema.makeFilter(
          (envelopes) =>
            new Set(envelopes.map(({ commandId }) => commandId)).size ===
            envelopes.length,
          { message: "Expected each commandId once" }
        )
      ),
    }),
    success: Schema.Array(CommandOutcome),
    error: Schema.Union([WorkspaceAccessDeniedError, WorkspaceBusyError]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

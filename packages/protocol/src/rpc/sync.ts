import { SyncCommand } from "@recount/domain/command";
import {
  IdempotencyConflictError,
  IdempotencyExpiredError,
  IdempotencyKey,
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
  (typeof SyncCommand.members)[number]["rejection"]["members"][number];

const collectKnownRejections = (): ReadonlyArray<KnownRejection> => {
  const unique = new Set<KnownRejection>();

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

const SyncCommandTagSchema = Schema.Literals(
  SyncCommand.members.map((command) => command.tag)
);

/**
 * One applied Command's result on the wire. Carrying `result` as JSON keeps `SyncRpcs` linear in
 * the number of Sync Commands instead of expanding an N-branch union; callers decode each result
 * with its Command's `success` schema.
 */
const AppliedCommandResult = Schema.Struct({
  tag: SyncCommandTagSchema,
  result: Schema.NullOr(Schema.Json),
});

export const AppliedPushOutcome = Schema.TaggedStruct("Applied", {
  results: Schema.Array(AppliedCommandResult),
});

/**
 * The Command that stopped its push, by position. An unrecognized future rejection tag decodes to
 * `UnknownRejection`, so a newer server never fails the decoding of a push response on an older
 * client.
 */
export const RejectedPushOutcome = Schema.TaggedStruct("Rejected", {
  index: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  error: Schema.Union([KnownRejections, UnrecognizedRejection]),
});

export const SyncPushOutcome = Schema.Union([
  AppliedPushOutcome,
  RejectedPushOutcome,
]);

export type SyncPushOutcome = typeof SyncPushOutcome.Type;

export const maxSyncPushCommands = 100;

/**
 * The write path for synced Workspace data. The Commands of one push run in one transaction, in
 * order, and apply all or none under the request's `idempotencyKey`.
 */
export class SyncRpcs extends RpcGroup.make(
  Rpc.make("sync/push", {
    payload: Schema.Struct({
      idempotencyKey: IdempotencyKey,
      commands: Schema.NonEmptyArray(SyncCommand).check(
        Schema.isMaxLength(maxSyncPushCommands)
      ),
    }),
    success: SyncPushOutcome,
    error: Schema.Union([
      WorkspaceAccessDeniedError,
      WorkspaceBusyError,
      IdempotencyConflictError,
      IdempotencyExpiredError,
    ]),
  })
)
  .middleware(WorkspaceRpcMiddleware)
  .middleware(SessionRpcMiddleware) {}

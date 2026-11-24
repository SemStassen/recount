import type { CommandId, WorkspaceId } from "@recount/kernel";
import {
  Array,
  Cause,
  Duration,
  Effect,
  Predicate,
  Schedule,
  Schema,
  Semaphore,
} from "effect";

import {
  CommandFailedError,
  UnknownRejection,
} from "#contract/command-outcome.ts";
import type { CommandFailureReason } from "#contract/command-outcome.ts";

type WireCommandOutcome<Rejection> =
  | { readonly _tag: "Applied"; readonly commandId: CommandId }
  | { readonly _tag: "Duplicate"; readonly commandId: CommandId }
  | {
      readonly _tag: "Rejected";
      readonly commandId: CommandId;
      readonly error: Rejection | UnknownRejection;
    }
  | {
      readonly _tag: "Failed";
      readonly commandId: CommandId;
      readonly reason: CommandFailureReason;
    };

interface OutboxEnvelope<Command> {
  readonly commandId: CommandId;
  readonly command: Command;
}

interface CommandOutboxOptions<
  SyncCommandUnion extends { readonly _tag: string },
  RejectionOf extends Record<
    SyncCommandUnion["_tag"],
    { readonly _tag: string }
  >,
  TransportFailure,
> {
  readonly makeEnvelope: (
    command: SyncCommandUnion
  ) => OutboxEnvelope<SyncCommandUnion>;
  readonly sendBatch: (
    workspaceId: WorkspaceId,
    envelopes: Array.NonEmptyReadonlyArray<OutboxEnvelope<SyncCommandUnion>>
  ) => Effect.Effect<
    ReadonlyArray<WireCommandOutcome<RejectionOf[SyncCommandUnion["_tag"]]>>,
    TransportFailure
  >;
  readonly commandCases: {
    readonly [Tag in SyncCommandUnion["_tag"]]: {
      readonly error: Schema.Schema<RejectionOf[Tag]>;
    };
  };
  readonly isUnknownTransportOutcome: (
    error: OutboxPushFailure<SyncCommandUnion, RejectionOf, TransportFailure>
  ) => boolean;
  readonly canRetry: () => boolean;
  readonly invalidateWorkspace: (
    workspaceId: WorkspaceId
  ) => Effect.Effect<void>;
  readonly pushTimeout?: Duration.Input;
}

export type OutboxPushFailure<
  Command extends { readonly _tag: string },
  RejectionOf extends Record<string, unknown>,
  TransportFailure,
> =
  | RejectionOf[Command["_tag"]]
  | UnknownRejection
  | CommandFailedError
  | TransportFailure
  | Cause.TimeoutError;

const defaultPushTimeout = Duration.seconds(10);

export const makeCommandOutbox = <
  SyncCommandUnion extends { readonly _tag: string },
  RejectionOf extends Record<
    SyncCommandUnion["_tag"],
    { readonly _tag: string }
  >,
  TransportFailure,
>({
  makeEnvelope,
  sendBatch,
  commandCases,
  isUnknownTransportOutcome,
  canRetry,
  invalidateWorkspace,
  pushTimeout = defaultPushTimeout,
}: CommandOutboxOptions<SyncCommandUnion, RejectionOf, TransportFailure>) => {
  const workspaceLocks = new Map<WorkspaceId, Semaphore.Semaphore>();

  const lockForWorkspace = (workspaceId: WorkspaceId): Semaphore.Semaphore => {
    const existing = workspaceLocks.get(workspaceId);

    if (existing !== undefined) {
      return existing;
    }

    const created = Semaphore.makeUnsafe(1);
    workspaceLocks.set(workspaceId, created);

    return created;
  };

  const isUnknownOutcome = <Command extends SyncCommandUnion>(
    error: OutboxPushFailure<Command, RejectionOf, TransportFailure>
  ): boolean => {
    if (Cause.isTimeoutError(error)) {
      return true;
    }

    if (
      Schema.is(UnknownRejection)(error) ||
      Schema.is(CommandFailedError)(error)
    ) {
      return false;
    }

    return isUnknownTransportOutcome(error);
  };

  const deliverOnce = Effect.fnUntraced(function* <
    Commands extends Array.NonEmptyReadonlyArray<SyncCommandUnion>,
  >(
    workspaceId: WorkspaceId,
    commands: Commands,
    envelopes: Array.NonEmptyReadonlyArray<OutboxEnvelope<SyncCommandUnion>>
  ): Effect.fn.Return<
    void,
    OutboxPushFailure<Commands[number], RejectionOf, TransportFailure>
  > {
    const outcomes = yield* sendBatch(workspaceId, envelopes);

    if (
      outcomes.length !== envelopes.length ||
      outcomes.some(
        (outcome, index) => outcome.commandId !== envelopes[index]?.commandId
      )
    ) {
      return yield* Effect.die(
        new Error("Sync push response did not match pushed Command ids.")
      );
    }

    const anyApplied = outcomes.some(
      (outcome) =>
        Predicate.isTagged(outcome, "Applied") ||
        Predicate.isTagged(outcome, "Duplicate")
    );

    if (anyApplied) {
      yield* invalidateWorkspace(workspaceId);
    }

    const failed = outcomes.find(
      (
        outcome
      ): outcome is Extract<
        (typeof outcomes)[number],
        { readonly _tag: "Failed" }
      > => Predicate.isTagged(outcome, "Failed")
    );

    if (failed !== undefined) {
      return yield* new CommandFailedError({
        commandId: failed.commandId,
        reason: failed.reason,
      });
    }

    const rejectedIndex = outcomes.findIndex(Predicate.isTagged("Rejected"));
    const rejected = rejectedIndex === -1 ? undefined : outcomes[rejectedIndex];

    if (rejected === undefined || !Predicate.isTagged(rejected, "Rejected")) {
      return yield* Effect.void;
    }

    if (Schema.is(UnknownRejection)(rejected.error)) {
      return yield* rejected.error;
    }

    const matchedCommand = commands[rejectedIndex];

    if (matchedCommand === undefined) {
      return yield* Effect.die(
        new Error(
          `Server rejected Command ${rejected.commandId} with undeclared error ${rejected.error._tag}.`
        )
      );
    }

    const tag: Commands[number]["_tag"] = matchedCommand._tag;

    const errorSchema: Schema.Schema<RejectionOf[Commands[number]["_tag"]]> =
      commandCases[tag].error;

    if (!Schema.is(errorSchema)(rejected.error)) {
      return yield* Effect.die(
        new Error(
          `Server rejected Command ${rejected.commandId} with undeclared error ${rejected.error._tag}.`
        )
      );
    }

    return yield* Effect.fail(rejected.error);
  });

  const deliverUntilKnown = <
    Commands extends Array.NonEmptyReadonlyArray<SyncCommandUnion>,
  >(
    workspaceId: WorkspaceId,
    commands: Commands,
    envelopes: Array.NonEmptyReadonlyArray<OutboxEnvelope<SyncCommandUnion>>
  ): Effect.Effect<
    void,
    OutboxPushFailure<Commands[number], RejectionOf, TransportFailure>
  > =>
    deliverOnce<Commands>(workspaceId, commands, envelopes).pipe(
      Effect.timeout(pushTimeout),
      Effect.retry({
        schedule: Schedule.exponential(Duration.seconds(1)),
        times: 3,
        while: (error) => isUnknownOutcome(error) && canRetry(),
      }),
      Effect.tapError((error) =>
        isUnknownOutcome(error) ? invalidateWorkspace(workspaceId) : Effect.void
      ),
      Effect.tapDefect((defect) =>
        Effect.logError("Command push failed unexpectedly", defect).pipe(
          Effect.annotateLogs({
            commandTags: envelopes.map(({ command }) => command._tag),
            commandIds: envelopes.map(({ commandId }) => commandId),
          })
        )
      )
    );

  const push = Effect.fn("CommandOutbox.push")(function* <
    Commands extends Array.NonEmptyReadonlyArray<SyncCommandUnion>,
  >(
    workspaceId: WorkspaceId,
    commands: Commands
  ): Effect.fn.Return<
    void,
    OutboxPushFailure<Commands[number], RejectionOf, TransportFailure>
  > {
    const envelopes = Array.map(commands, (command) => makeEnvelope(command));

    return yield* lockForWorkspace(workspaceId).withPermits(1)(
      deliverUntilKnown<Commands>(workspaceId, commands, envelopes)
    );
  });

  return { push };
};

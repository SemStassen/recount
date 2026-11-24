import { describe, expect, it } from "@effect/vitest";
import {
  anyWorkspaceMember,
  CommandId,
  generateUuid,
  WorkspaceCommand,
  WorkspaceId,
} from "@recount/kernel";
import { Effect, Exit, Fiber, Latch, Option, Schema } from "effect";

import { makeCommandOutbox } from "../src/client/index.ts";
import {
  commandEnvelope,
  CommandFailedError,
  makeCommandOutcome,
  UnknownRejection,
} from "../src/contract/index.ts";

class SampleRejectedError extends Schema.TaggedError<SampleRejectedError>()(
  "sample/SampleRejectedError",
  {}
) {}

class NonRetryableRpcFailure extends Schema.TaggedError<NonRetryableRpcFailure>()(
  "sample/NonRetryableRpcFailure",
  {}
) {}

const DoThingCommand = WorkspaceCommand(
  "sample/DoThing",
  { name: Schema.String },
  { access: anyWorkspaceMember, rejects: [SampleRejectedError] }
);

const SampleSyncCommand = Schema.Union([DoThingCommand]).pipe(
  Schema.toTaggedUnion("_tag")
);

type SampleSyncCommand = typeof SampleSyncCommand.Type;

const SampleEnvelope = commandEnvelope(SampleSyncCommand);
const SampleOutcome = makeCommandOutcome([DoThingCommand]);

interface SampleRejectionMap {
  readonly "sample/DoThing": SampleRejectedError;
}

describe(makeCommandOutbox, () => {
  it.effect(
    "isolates locks per Workspace so a hung push in Workspace A never blocks Workspace B",
    () =>
      Effect.gen(function* () {
        const workspaceA = WorkspaceId.make(generateUuid());
        const workspaceB = WorkspaceId.make(generateUuid());
        const enteredA = yield* Latch.make();
        const releaseA = yield* Latch.make();
        const invalidated: Array<WorkspaceId> = [];

        const outbox = makeCommandOutbox<
          SampleSyncCommand,
          SampleRejectionMap,
          NonRetryableRpcFailure
        >({
          makeEnvelope: (command) => SampleEnvelope.make({ command }),
          sendBatch: Effect.fnUntraced(function* (workspaceId, envelopes) {
            if (workspaceId === workspaceA) {
              yield* enteredA.open;
              yield* releaseA.await;
            }

            return envelopes.map(({ commandId }) =>
              SampleOutcome.cases.Applied.make({ commandId })
            );
          }),
          commandCases: SampleSyncCommand.cases,
          isUnknownTransportOutcome: () => false,
          canRetry: () => true,
          invalidateWorkspace: (workspaceId) =>
            Effect.sync(() => {
              invalidated.push(workspaceId);
            }),
        });

        const fiberA = yield* Effect.forkChild(
          outbox.push(workspaceA, [DoThingCommand.make({ name: "A" })])
        );

        yield* enteredA.await;

        yield* outbox.push(workspaceB, [DoThingCommand.make({ name: "B" })]);
        expect(invalidated).toStrictEqual([workspaceB]);

        yield* releaseA.open;
        yield* Fiber.join(fiberA);
        expect(invalidated).toStrictEqual([workspaceB, workspaceA]);
      })
  );

  it.effect(
    "does not retry non-transport errors, UnknownRejection, or CommandFailedError",
    () =>
      Effect.gen(function* () {
        const workspaceId = WorkspaceId.make(generateUuid());
        let attempts = 0;

        const nonRetryableOutbox = makeCommandOutbox<
          SampleSyncCommand,
          SampleRejectionMap,
          NonRetryableRpcFailure
        >({
          makeEnvelope: (command) => SampleEnvelope.make({ command }),
          sendBatch: () =>
            Effect.sync(() => {
              attempts += 1;
            }).pipe(Effect.andThen(Effect.fail(new NonRetryableRpcFailure()))),
          commandCases: SampleSyncCommand.cases,
          isUnknownTransportOutcome: () => false,
          canRetry: () => true,
          invalidateWorkspace: () => Effect.void,
        });

        const nonRetryableExit = yield* Effect.exit(
          nonRetryableOutbox.push(workspaceId, [
            DoThingCommand.make({ name: "once" }),
          ])
        );

        expect(attempts).toBe(1);
        expect(Exit.findErrorOption(nonRetryableExit)).toStrictEqual(
          Option.some(new NonRetryableRpcFailure())
        );

        let unknownCalls = 0;

        const unknownOutbox = makeCommandOutbox<
          SampleSyncCommand,
          SampleRejectionMap,
          NonRetryableRpcFailure
        >({
          makeEnvelope: (command) => SampleEnvelope.make({ command }),
          sendBatch: (_ws, envelopes) =>
            Effect.sync(() => {
              unknownCalls += 1;

              return envelopes.map(({ commandId }) =>
                SampleOutcome.cases.Rejected.make({
                  commandId,
                  error: new UnknownRejection({ tag: "sample/FutureError" }),
                })
              );
            }),
          commandCases: SampleSyncCommand.cases,
          isUnknownTransportOutcome: () => true,
          canRetry: () => true,
          invalidateWorkspace: () => Effect.void,
        });

        const unknownExit = yield* Effect.exit(
          unknownOutbox.push(workspaceId, [
            DoThingCommand.make({ name: "future" }),
          ])
        );

        expect(unknownCalls).toBe(1);
        expect(Exit.findErrorOption(unknownExit)).toStrictEqual(
          Option.some(new UnknownRejection({ tag: "sample/FutureError" }))
        );

        let failedCalls = 0;
        let refreshes = 0;

        const failedOutbox = makeCommandOutbox<
          SampleSyncCommand,
          SampleRejectionMap,
          NonRetryableRpcFailure
        >({
          makeEnvelope: (command) => SampleEnvelope.make({ command }),
          sendBatch: (_ws, envelopes) =>
            Effect.sync(() => {
              failedCalls += 1;

              return envelopes.map(({ commandId }, index) =>
                index === 0
                  ? SampleOutcome.cases.Applied.make({ commandId })
                  : SampleOutcome.cases.Failed.make({
                      commandId,
                      reason: "internal",
                    })
              );
            }),
          commandCases: SampleSyncCommand.cases,
          isUnknownTransportOutcome: () => true,
          canRetry: () => true,
          invalidateWorkspace: () =>
            Effect.sync(() => {
              refreshes += 1;
            }),
        });

        const failedExit = yield* Effect.exit(
          failedOutbox.push(workspaceId, [
            DoThingCommand.make({ name: "first" }),
            DoThingCommand.make({ name: "second" }),
          ])
        );

        expect(failedCalls).toBe(1);
        expect(refreshes).toBe(1);
        expect(
          Option.getOrThrow(Exit.findErrorOption(failedExit))
        ).toBeInstanceOf(CommandFailedError);
      })
  );

  it.effect(
    "dies when the server returns mismatched outcome count or commandId order",
    () =>
      Effect.gen(function* () {
        const workspaceId = WorkspaceId.make(generateUuid());

        const mismatchedOutbox = makeCommandOutbox<
          SampleSyncCommand,
          SampleRejectionMap,
          NonRetryableRpcFailure
        >({
          makeEnvelope: (command) => SampleEnvelope.make({ command }),
          sendBatch: () =>
            Effect.succeed([
              SampleOutcome.cases.Applied.make({
                commandId: CommandId.make(generateUuid()),
              }),
            ]),
          commandCases: SampleSyncCommand.cases,
          isUnknownTransportOutcome: () => false,
          canRetry: () => false,
          invalidateWorkspace: () => Effect.void,
        });

        const exit = yield* Effect.exit(
          mismatchedOutbox.push(workspaceId, [
            DoThingCommand.make({ name: "mismatch" }),
          ])
        );

        expect(Exit.hasDies(exit)).toBe(true);
      })
  );
});

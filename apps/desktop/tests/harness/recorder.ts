import type { RecordedActivityStatus } from "@recount/app-ui/host";
import {
  Context,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  Scope,
  Stream,
} from "effect";

import type { RecorderPreferenceStoreError } from "../../src/main/recorder/errors.ts";
import { RecorderPreferenceStore } from "../../src/main/recorder/preference-store.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import {
  RecordingEngine,
  RecordingEngineFailure,
} from "../../src/main/recorder/recording-engine.ts";
import type {
  CaptureAccessMode,
  RecordingEngineSession,
} from "../../src/main/recorder/recording-engine.ts";
import { emptyRecordedActivitySummary } from "../fixtures/recorded-activity-summary.ts";

interface RecorderPreferences {
  readonly captureEnabled: boolean;
}

/** What ran, what stopped and what never started, in order: the outcomes a user depends on. */
export type RecorderEvent =
  | "engine opened"
  | "engine failed to open"
  | "engine closed"
  | `capture started (${CaptureAccessMode})`
  | `capture failed to start (${CaptureAccessMode})`
  | "capture stopped";

/** A partial status: only the named fields must match. */
export interface StatusMatch {
  readonly captureEnabled?: boolean;
  readonly historyAvailability?: RecordedActivityStatus["historyAvailability"];
  readonly capture?: {
    readonly phase?: RecordedActivityStatus["capture"]["phase"];
    readonly reason?: "permissionRequired" | "unavailable";
  };
}

export interface RecorderHarnessOptions {
  /** The persisted capture intent at startup; leave it out for a first launch. */
  readonly captureEnabled?: boolean;
  readonly recoveryAttempts?: number;
  readonly recoveryDelay?: number;
  /**
   * Runs inside every engine open, numbered from 1, in the engine's scope.
   * Fail it, hold it on a Deferred, or add a finalizer to shape startup and cleanup.
   */
  readonly openEngine?: (
    attempt: number
  ) => Effect.Effect<void, RecordingEngineFailure, Scope.Scope>;
  /** Runs inside every capture acquisition, numbered from 1, in the capture's scope. */
  readonly acquireCapture?: (
    attempt: number,
    access: CaptureAccessMode
  ) => Effect.Effect<void, RecordingEngineFailure, Scope.Scope>;
  /** Runs before a history query answers, for example to hold it open. */
  readonly query?: Effect.Effect<void>;
  /** Runs before a preference save is stored; failing it leaves the old value. */
  readonly savePreferences?: (
    preferences: RecorderPreferences
  ) => Effect.Effect<void, RecorderPreferenceStoreError>;
}

const matches = (status: RecordedActivityStatus, expected: StatusMatch) =>
  (expected.captureEnabled === undefined ||
    status.captureEnabled === expected.captureEnabled) &&
  (expected.historyAvailability === undefined ||
    status.historyAvailability === expected.historyAvailability) &&
  (expected.capture?.phase === undefined ||
    status.capture.phase === expected.capture.phase) &&
  (expected.capture?.reason === undefined ||
    ("reason" in status.capture &&
      status.capture.reason === expected.capture.reason));

/**
 * The real Recorder over a scripted engine and an in-memory preference store,
 * already running. Its own scope stands for the process: `shutdown` closes it,
 * and the test scope closes it otherwise.
 */
export const makeRecorderHarness = Effect.fnUntraced(function* (
  options: RecorderHarnessOptions = {}
) {
  const eventLog: Array<RecorderEvent> = [];
  let engineOpens = 0;
  let captureAcquisitions = 0;

  let engineFailure:
    | Deferred.Deferred<never, RecordingEngineFailure>
    | undefined;

  let captureFailure:
    | Deferred.Deferred<never, RecordingEngineFailure>
    | undefined;

  let stored: RecorderPreferences | null =
    options.captureEnabled === undefined
      ? null
      : { captureEnabled: options.captureEnabled };

  const record = (event: RecorderEvent) =>
    Effect.sync(() => {
      eventLog.push(event);
    });

  // The closing event is registered first so it runs after every other
  // finalizer of the lifetime, including the ones a script adds.
  const recordLifetime = <A, E>(
    acquire: Effect.Effect<A, E, Scope.Scope>,
    events: {
      readonly opened: RecorderEvent;
      readonly failed: RecorderEvent;
      readonly closed: RecorderEvent;
    }
  ) =>
    Effect.gen(function* () {
      let isOpen = false;
      yield* Effect.addFinalizer(() =>
        isOpen ? record(events.closed) : Effect.void
      );

      const value = yield* acquire.pipe(
        Effect.tapError(() => record(events.failed))
      );

      isOpen = true;
      yield* record(events.opened);

      return value;
    });

  const acquireCapture: RecordingEngineSession["acquireCapture"] = (access) =>
    recordLifetime(
      Effect.gen(function* () {
        captureAcquisitions += 1;
        yield* (
          options.acquireCapture?.(captureAcquisitions, access) ?? Effect.void
        );
        const failed = yield* Deferred.make<never, RecordingEngineFailure>();
        captureFailure = failed;
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            captureFailure = undefined;
          })
        );

        return { waitForFailure: Deferred.await(failed) };
      }),
      {
        opened: `capture started (${access})`,
        failed: `capture failed to start (${access})`,
        closed: "capture stopped",
      }
    );

  const engine = RecordingEngine.of({
    open: recordLifetime(
      Effect.gen(function* () {
        engineOpens += 1;
        yield* options.openEngine?.(engineOpens) ?? Effect.void;
        const failed = yield* Deferred.make<never, RecordingEngineFailure>();
        engineFailure = failed;
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            engineFailure = undefined;
          })
        );

        return {
          acquireCapture,
          getRecordedActivitySummary: () =>
            (options.query ?? Effect.void).pipe(
              Effect.as(emptyRecordedActivitySummary)
            ),
          getRecordedActivityEvidence: (query) =>
            (options.query ?? Effect.void).pipe(
              Effect.as({ ...query, observations: [] })
            ),
          waitForFailure: Deferred.await(failed),
        } satisfies RecordingEngineSession;
      }),
      {
        opened: "engine opened",
        failed: "engine failed to open",
        closed: "engine closed",
      }
    ),
  });

  const preferences = RecorderPreferenceStore.of({
    load: Effect.sync(() => stored),
    save: (next) =>
      (options.savePreferences?.(next) ?? Effect.void).pipe(
        Effect.andThen(
          Effect.sync(() => {
            stored = next;
          })
        )
      ),
  });

  const recorderScope = yield* Scope.fork(yield* Effect.scope);

  const recorder = Context.get(
    yield* Layer.buildWithScope(
      Recorder.layer(options).pipe(
        Layer.provide(Layer.succeed(RecordingEngine, engine)),
        Layer.provide(Layer.succeed(RecorderPreferenceStore, preferences))
      ),
      recorderScope
    ),
    Recorder
  );

  const run: Fiber.Fiber<void> = yield* recorder.run.pipe(
    Effect.forkScoped({ startImmediately: true })
  );

  return {
    recorder,
    /** The Recorder for code that runs it, such as the app lifecycle; its run joins the harness's. */
    layer: Layer.succeed(Recorder, { ...recorder, run: Fiber.join(run) }),
    /** The Recorder's root fiber, which ends only with a defect. */
    run,
    log: Effect.sync((): ReadonlyArray<RecorderEvent> => [...eventLog]),
    storedPreferences: Effect.sync(() => stored),
    /** Waits for the first status, current or later, that matches. */
    awaitStatus: (expected: StatusMatch) =>
      recorder.captureStatusChanges.pipe(
        Stream.filter((status) => matches(status, expected)),
        Stream.runHead,
        Effect.map(Option.getOrThrow)
      ),
    /** Fails the running engine, as if its process exited. */
    crashEngine: (
      failure = new RecordingEngineFailure({
        reason: "processExited",
        cause: "The test crashed the engine.",
      })
    ) =>
      Effect.suspend(() =>
        engineFailure
          ? Deferred.fail(engineFailure, failure)
          : Effect.die(new Error("No engine is open to crash."))
      ),
    /** Fails the running capture, as if its health checks stalled. */
    failCapture: (
      failure = new RecordingEngineFailure({
        reason: "captureUnhealthy",
        cause: "The test failed capture.",
      })
    ) =>
      Effect.suspend(() =>
        captureFailure
          ? Deferred.fail(captureFailure, failure)
          : Effect.die(new Error("No capture is running to fail."))
      ),
    /** Closes the Recorder as quitting would. */
    shutdown: Scope.close(recorderScope, Exit.void),
  };
});

export type RecorderHarness = Effect.Success<
  ReturnType<typeof makeRecorderHarness>
>;

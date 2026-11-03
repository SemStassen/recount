import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { TestClock } from "effect/testing";

import { RecordingEngineDiagnostics } from "../../src/main/recorder/recording-engine-diagnostics.ts";
import { RecordingEngine } from "../../src/main/recorder/recording-engine.ts";
import { recordingEngineScreenpipeLayer } from "../../src/main/recorder/screenpipe/session.ts";
import { recordedActivityQuery } from "../fixtures/recorded-activity-query.ts";
import { makeFakeScreenpipe } from "../harness/screenpipe/fake-screenpipe.ts";
import type { FakeScreenpipeMode } from "../harness/screenpipe/fake-screenpipe.ts";

const dependenciesLayer = Layer.mergeAll(
  NodeServices.layer,
  FetchHttpClient.layer,
  Layer.succeed(RecordingEngineDiagnostics, { record: () => Effect.void })
);

/** The production session launching a fake Screenpipe in the given mode. */
const startSession = Effect.fnUntraced(function* (mode: FakeScreenpipeMode) {
  const fake = yield* makeFakeScreenpipe({ mode });

  return {
    fake,
    acquire: Effect.gen(function* () {
      const recordingEngine = yield* RecordingEngine;

      return yield* recordingEngine.open;
    }).pipe(
      Effect.provide(
        recordingEngineScreenpipeLayer(
          {
            executablePath: fake.executablePath,
            dataDirectory: fake.dataDirectory,
          },
          () => Effect.void
        ).pipe(
          Layer.provide(fake.spawner.pipe(Layer.provide(NodeServices.layer)))
        )
      )
    ),
    /** Whether the fake this session started is still running. */
    isChildRunning: fake.child.pipe(Effect.flatMap((child) => child.isRunning)),
  };
});

describe("Screenpipe session", () => {
  it.live(
    "only an explicit capture start asks for screen recording permission",
    () =>
      Effect.gen(function* () {
        const session = yield* startSession("healthy");
        const engine = yield* session.acquire;

        yield* Effect.scoped(engine.acquireCapture("check"));
        yield* Effect.scoped(engine.acquireCapture("request"));

        expect(
          (yield* session.fake.captureRequests).filter(({ enabled }) => enabled)
        ).toStrictEqual([
          { enabled: true, request_permissions: false },
          { enabled: true, request_permissions: true },
        ]);
        // Stopping capture leaves history to the same engine.
        yield* engine.getRecordedActivitySummary(recordedActivityQuery);
        const pids = yield* session.fake.pids;
        expect(pids).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(dependenciesLayer))
  );

  it.live.each([
    ["ignores SIGTERM", "stubborn"],
    ["refuses to stop capture", "stop-rejected"],
  ] as const)("an engine that %s is killed", ([, mode]) =>
    Effect.gen(function* () {
      const session = yield* startSession(mode);

      yield* Effect.scoped(
        Effect.gen(function* () {
          const engine = yield* session.acquire;
          yield* Effect.scoped(engine.acquireCapture("check"));
        })
      );

      const isChildRunning = yield* session.isChildRunning;
      expect(isChildRunning).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(dependenciesLayer))
  );

  it.effect("startup gives up after its window and releases the child", () =>
    Effect.gen(function* () {
      const session = yield* startSession("unhealthy");

      const starting = yield* Effect.scoped(session.acquire).pipe(
        Effect.forkChild
      );

      // The child answers in real time while its deadline runs on the test
      // clock, so advance until startup gives up rather than assume the
      // deadline is already registered.
      yield* TestClock.adjust("1 second").pipe(
        Effect.repeat({ until: () => starting.pollUnsafe() !== undefined })
      );

      const startingError = yield* Fiber.join(starting).pipe(Effect.flip);
      expect(startingError).toMatchObject({
        reason: "readinessTimeout",
      });
      const isChildRunning = yield* session.isChildRunning;
      expect(isChildRunning).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(dependenciesLayer))
  );

  it.live("an unanswered readiness request does not stall startup", () =>
    Effect.gen(function* () {
      const session = yield* startSession("drop-first-request");

      yield* session.acquire;
    }).pipe(Effect.scoped, Effect.provide(dependenciesLayer))
  );

  // The readiness deadline runs on the test clock and never advances here, so
  // only noticing the exit can end startup.
  it.effect("startup fails as soon as the engine exits", () =>
    Effect.gen(function* () {
      const session = yield* startSession("exits");

      const acquireError = yield* Effect.scoped(session.acquire).pipe(
        Effect.flip
      );

      expect(acquireError).toMatchObject({ reason: "processExited" });
    }).pipe(Effect.scoped, Effect.provide(dependenciesLayer))
  );
});

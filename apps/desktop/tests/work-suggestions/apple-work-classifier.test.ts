import { assert, describe, expect, it } from "@effect/vitest";
import type { Cause } from "effect";
import {
  ConfigProvider,
  Deferred,
  Effect,
  Fiber,
  Match,
  Queue,
  Schema,
  Sink,
  Stream,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { acquireAppleWorkClassifier } from "../../src/application/main/work-suggestions/apple-work-classifier.ts";

const request = {
  runId: "run",
  start: 0,
  end: 60_000,
  projects: [],
  activities: [],
};

const candidate = { id: "candidate", start: 0, end: 60_000, evidence: [] };

const nativeRequest = Schema.Struct({
  requestId: Schema.String,
  candidateId: Schema.String,
});

const encoder = new TextEncoder();

const decoder = new TextDecoder();

const makeClassifier = Effect.fn("desktop/makeClassifier")(function* (
  mode: "healthy" | "malformed" | "oversized" | "stalled"
) {
  const output = yield* Queue.unbounded<Uint8Array, Cause.Done>();
  const exited = yield* Deferred.make<ChildProcessSpawner.ExitCode>();
  const entered = yield* Deferred.make<boolean>();
  let hasStopped = false;
  let calls = 0;

  const handle = ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: Deferred.await(exited),
    isRunning: Effect.sync(() => !hasStopped),
    stdin: Sink.drain,
    stdout: Stream.fromQueue(output),
    stderr: Stream.empty,
    all: Stream.fromQueue(output),
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.succeed(Effect.void),
    kill: () =>
      Effect.gen(function* () {
        hasStopped = true;
        yield* Queue.end(output);
        yield* Deferred.succeed(exited, ChildProcessSpawner.ExitCode(0));
      }),
  });

  const spawner = ChildProcessSpawner.make((command) =>
    Effect.gen(function* () {
      assert.ok(ChildProcess.isStandardCommand(command));

      if (!ChildProcess.isStandardCommand(command)) {
        return yield* Effect.die(new Error("Expected a standard command"));
      }

      // oxlint-disable-next-line vitest/no-standalone-expect -- This Effect.fn command observer is acquired and executed by the tests below.
      expect(command.options.env).toStrictEqual({
        PATH: "test-path",
        HOME: "test-home",
      });
      const input = command.options.stdin;

      if (!Stream.isStream(input)) {
        return yield* Effect.die(new Error("Expected streaming stdin"));
      }

      yield* input.pipe(
        Stream.runForEach((chunk) =>
          Effect.gen(function* () {
            const payload = yield* Schema.decodeEffect(
              Schema.fromJsonString(nativeRequest)
            )(decoder.decode(chunk));

            calls += 1;
            yield* Deferred.succeed(entered, true);

            if (mode === "stalled") {
              return;
            }

            const reply = Match.value(mode).pipe(
              Match.when("oversized", () => "x".repeat(16_385)),
              Match.when("malformed", () => "not-json\n"),
              Match.orElse(
                () =>
                  `${JSON.stringify({ version: 1, requestId: payload.requestId, candidateId: payload.candidateId, projectId: null, activityId: null })}\n`
              )
            );

            // Exercise UTF-8/text framing across separate chunks, not just whole lines.
            yield* Queue.offer(output, encoder.encode(reply.slice(0, 8)));
            yield* Queue.offer(output, encoder.encode(reply.slice(8)));
          })
        ),
        Effect.orDie,
        Effect.forkScoped
      );

      return yield* Effect.acquireRelease(Effect.succeed(handle), () =>
        handle.kill().pipe(Effect.orDie)
      );
    })
  );

  const classifier = yield* acquireAppleWorkClassifier("classifier").pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    Effect.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({ PATH: "test-path", HOME: "test-home" })
      )
    )
  );

  return { classifier, entered, stopped: () => hasStopped, calls: () => calls };
});

describe("native classifier Effect adapter", () => {
  it.effect(
    "serially exchanges framed replies and releases the child with its scope",
    () =>
      Effect.gen(function* () {
        const completed = yield* Effect.scoped(
          Effect.gen(function* () {
            const host = yield* makeClassifier("healthy");

            for (let run = 0; run < 2; run += 1) {
              const reply = yield* host.classifier.classify(candidate, request);
              expect(reply.candidateId).toBe(candidate.id);
            }

            expect(host.calls()).toBe(2);

            return host;
          })
        );

        expect(completed.stopped()).toBe(true);
      })
  );

  it.effect(
    "returns typed protocol errors and terminates malformed or oversized output",
    () =>
      Effect.gen(function* () {
        for (const mode of ["malformed", "oversized"] as const) {
          const host = yield* makeClassifier(mode);

          const error = yield* host.classifier
            .classify(candidate, request)
            .pipe(Effect.flip);

          expect(error.reason).toBe(
            mode === "malformed" ? "invalidResult" : "failed"
          );
          expect(host.stopped()).toBe(true);
        }
      })
  );

  it.effect("cancellation terminates a pending native exchange", () =>
    Effect.gen(function* () {
      const host = yield* makeClassifier("stalled");

      const running = yield* host.classifier
        .classify(candidate, request)
        .pipe(Effect.forkChild);

      yield* Deferred.await(host.entered);
      yield* Fiber.interrupt(running);
      expect(host.stopped()).toBe(true);
    })
  );
});

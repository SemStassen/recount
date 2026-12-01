import { describe, expect, it } from "@effect/vitest";
import { WorkspaceId } from "@recount/kernel";
import type { Cause } from "effect";
import {
  ConfigProvider,
  DateTime,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Latch,
  Queue,
  Schema,
  Sink,
  Stream,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { acquireAppleWorkClassifier } from "./apple-work-classifier.ts";

const request = {
  runId: "run",
  scope: "day" as const,
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  range: { start: DateTime.makeUnsafe(0), end: DateTime.makeUnsafe(60_000) },
  projects: [],
  activities: [],
};

const candidate = {
  id: "candidate",
  interval: { start: DateTime.makeUnsafe(0), end: DateTime.makeUnsafe(60_000) },
  evidence: [],
};

const NativeRequest = Schema.Struct({
  requestId: Schema.String,
  candidateId: Schema.String,
});

const encoder = new TextEncoder();

const decoder = new TextDecoder();

const makeClassifier = Effect.fnUntraced(function* (
  mode: "malformed" | "oversized" | "stalled"
) {
  const output = yield* Queue.unbounded<Uint8Array, Cause.Done>();
  const exited = yield* Deferred.make<ChildProcessSpawner.ExitCode>();
  const entered = yield* Latch.make();
  let hasStopped = false;

  const spawner = ChildProcessSpawner.make((command) =>
    Effect.gen(function* () {
      if (!ChildProcess.isStandardCommand(command)) {
        return yield* Effect.die(new Error("Expected a standard command"));
      }

      const input = command.options.stdin;

      if (!Stream.isStream(input)) {
        return yield* Effect.die(new Error("Expected streaming stdin"));
      }

      const handle = yield* Effect.acquireRelease(
        Effect.sync(() =>
          ChildProcessSpawner.makeHandle({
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
            kill: Effect.fnUntraced(function* () {
              hasStopped = true;
              yield* Queue.end(output);
              yield* Deferred.succeed(exited, ChildProcessSpawner.ExitCode(0));
            }),
          })
        ),
        (acquiredHandle) => acquiredHandle.kill().pipe(Effect.orDie)
      );

      yield* input.pipe(
        Stream.runForEach((chunk) =>
          Effect.gen(function* () {
            yield* Schema.decodeEffect(Schema.fromJsonString(NativeRequest))(
              decoder.decode(chunk)
            );

            yield* entered.open;

            if (mode === "stalled") {
              return;
            }

            const reply =
              mode === "oversized" ? "x".repeat(16_385) : "not-json\n";

            // Exercise UTF-8/text framing across separate chunks, not just whole lines.
            yield* Queue.offer(output, encoder.encode(reply.slice(0, 8)));
            yield* Queue.offer(output, encoder.encode(reply.slice(8)));
          })
        ),
        Effect.orDie,
        Effect.forkScoped
      );

      return handle;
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

  return { classifier, entered, stopped: () => hasStopped };
});

describe("native classifier Effect adapter", () => {
  it.effect(
    "malformed output fails as invalidResult and terminates the classifier",
    () =>
      Effect.gen(function* () {
        const host = yield* makeClassifier("malformed");

        const error = yield* host.classifier
          .classify(candidate, request)
          .pipe(Effect.flip);

        expect(error.reason).toBe("invalidResult");
        expect(host.stopped()).toBe(true);
      })
  );

  it.effect("oversized output dies and terminates the classifier", () =>
    Effect.gen(function* () {
      const host = yield* makeClassifier("oversized");

      const exit = yield* Effect.exit(
        host.classifier.classify(candidate, request)
      );

      expect(Exit.hasDies(exit)).toBe(true);
      expect(host.stopped()).toBe(true);
    })
  );

  it.effect("cancellation terminates a pending native exchange", () =>
    Effect.gen(function* () {
      const host = yield* makeClassifier("stalled");

      const running = yield* host.classifier
        .classify(candidate, request)
        .pipe(Effect.forkChild);

      yield* host.entered.await;
      yield* Fiber.interrupt(running);
      expect(host.stopped()).toBe(true);
    })
  );
});

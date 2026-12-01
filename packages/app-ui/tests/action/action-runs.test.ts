import { it } from "@effect/vitest";
import { Deferred, Effect, Fiber } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect } from "vite-plus/test";

import {
  isActionPendingAtom,
  isAnyActionPendingAtom,
  withActionRun,
} from "../../src/action/action-runs.ts";

const isPending = Effect.fnUntraced(function* (runKey: string) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  return atomRegistry.get(isActionPendingAtom(runKey));
});

const startRun = (
  runKey: string,
  gate: Deferred.Deferred<boolean>,
  started: Array<string>
) =>
  withActionRun(runKey, () =>
    Effect.sync(() => {
      started.push(runKey);
    }).pipe(Effect.andThen(Deferred.await(gate)))
  ).pipe(Effect.forkChild({ startImmediately: true }));

describe(withActionRun, () => {
  it.effect("drops a second run of the same action on the same record", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const started: Array<string> = [];
      const runKey = "project.delete:1";

      const first = yield* startRun(runKey, gate, started);
      const second = yield* startRun(runKey, gate, started);

      yield* Fiber.join(second);

      expect(started).toStrictEqual([runKey]);
      expect(yield* isPending(runKey)).toBe(true);

      yield* Deferred.succeed(gate, true);
      yield* Fiber.join(first);

      expect(yield* isPending(runKey)).toBe(false);
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect(
    "runs another action on the same record, and the same action on another record",
    () =>
      Effect.gen(function* () {
        const gate = yield* Deferred.make<boolean>();
        const started: Array<string> = [];

        const runKeys = [
          "project.delete:1",
          "project.archive:1",
          "project.delete:2",
        ];

        const fibers = yield* Effect.forEach(
          runKeys,
          (runKey) => startRun(runKey, gate, started),
          { concurrency: 1 }
        );

        expect(started).toStrictEqual(runKeys);

        yield* Deferred.succeed(gate, true);
        yield* Fiber.joinAll(fibers);
      }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("clears the run when it is interrupted or dies", () =>
    Effect.gen(function* () {
      const runKey = "project.delete:1";

      const interrupted = yield* withActionRun(runKey, () => Effect.never).pipe(
        Effect.forkChild({ startImmediately: true })
      );

      yield* Fiber.interrupt(interrupted);
      expect(yield* isPending(runKey)).toBe(false);

      yield* withActionRun(runKey, () => Effect.die(new Error("broken"))).pipe(
        Effect.exit
      );
      expect(yield* isPending(runKey)).toBe(false);
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("is not pending while waiting for confirmation", () =>
    Effect.gen(function* () {
      const atomRegistry = yield* AtomRegistry.AtomRegistry;
      const deleteKey = "project.delete:1";
      const rowAtom = isAnyActionPendingAtom([deleteKey, "project.archive:1"]);
      const otherRowAtom = isAnyActionPendingAtom(["project.delete:2"]);

      expect(atomRegistry.get(rowAtom)).toBe(false);

      yield* withActionRun(deleteKey, (actionRun) =>
        Effect.gen(function* () {
          expect(atomRegistry.get(rowAtom)).toBe(true);
          expect(atomRegistry.get(otherRowAtom)).toBe(false);

          yield* actionRun.setPhase("confirming");
          expect(yield* isPending(deleteKey)).toBe(false);
          expect(atomRegistry.get(rowAtom)).toBe(false);
        })
      );

      expect(atomRegistry.get(rowAtom)).toBe(false);
    }).pipe(Effect.provide(AtomRegistry.layer))
  );
});

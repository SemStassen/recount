import { it } from "@effect/vitest";
import { Project, projectDefaults, ProjectName } from "@recount/domain/project";
import { generateUuid, ProjectId } from "@recount/kernel";
import { Array, Deferred, Effect, Fiber, Option } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, vi } from "vite-plus/test";

import {
  actionRunPhaseAtom,
  isAnyActionWorkingAtom,
  withActionRun,
} from "../../src/atoms/action-run.ts";
import { projectActions } from "../../src/features/project/project-actions.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const project = (name: string) => ({
  ...Project.make({
    id: ProjectId.make(generateUuid()),
    ...projectDefaults,
    name: ProjectName.make(name),
  }),
  externalProject: null,
});

const website = project("Website");

const projectAction = (id: string) =>
  Array.findFirst(projectActions, (action) => action.id === id).pipe(
    Option.getOrThrow
  );

const deleteProjectAction = projectAction("project.delete");

const archiveProjectAction = projectAction("project.archive");

const phaseOf = Effect.fnUntraced(function* (runKey: string) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  return atomRegistry.get(actionRunPhaseAtom(runKey));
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
      const runKey = deleteProjectAction.runKey(website);

      const first = yield* startRun(runKey, gate, started);
      const second = yield* startRun(runKey, gate, started);

      yield* Fiber.join(second);

      expect(started).toStrictEqual([runKey]);
      expect(yield* phaseOf(runKey)).toBe("working");

      yield* Deferred.succeed(gate, true);
      yield* Fiber.join(first);

      expect(yield* phaseOf(runKey)).toBeNull();
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect(
    "runs another action on the same record, and the same action on another record",
    () =>
      Effect.gen(function* () {
        const gate = yield* Deferred.make<boolean>();
        const started: Array<string> = [];

        const runKeys = [
          deleteProjectAction.runKey(website),
          archiveProjectAction.runKey(website),
          deleteProjectAction.runKey(project("Mobile app")),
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
      const runKey = deleteProjectAction.runKey(website);

      const interrupted = yield* withActionRun(runKey, () => Effect.never).pipe(
        Effect.forkChild({ startImmediately: true })
      );

      yield* Fiber.interrupt(interrupted);
      expect(yield* phaseOf(runKey)).toBeNull();

      yield* withActionRun(runKey, () => Effect.die(new Error("broken"))).pipe(
        Effect.exit
      );
      expect(yield* phaseOf(runKey)).toBeNull();
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("is not working while the run waits for an answer", () =>
    withActionRun(deleteProjectAction.runKey(website), (actionRun) =>
      Effect.gen(function* () {
        yield* actionRun.setPhase("asking");
        expect(yield* phaseOf(deleteProjectAction.runKey(website))).toBe(
          "asking"
        );
      })
    ).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect(
    "tracks whether any key in a row's action set is working via isAnyActionWorkingAtom",
    () =>
      Effect.gen(function* () {
        const atomRegistry = yield* AtomRegistry.AtomRegistry;
        const other = project("Mobile app");
        const websiteDelete = deleteProjectAction.runKey(website);
        const websiteArchive = archiveProjectAction.runKey(website);
        const otherDelete = deleteProjectAction.runKey(other);

        const websiteRowAtom = isAnyActionWorkingAtom(
          `${websiteDelete}\0${websiteArchive}`
        );

        const otherRowAtom = isAnyActionWorkingAtom(otherDelete);

        expect(atomRegistry.get(websiteRowAtom)).toBe(false);

        yield* withActionRun(websiteDelete, (actionRun) =>
          Effect.gen(function* () {
            expect(atomRegistry.get(websiteRowAtom)).toBe(true);
            expect(atomRegistry.get(otherRowAtom)).toBe(false);

            yield* actionRun.setPhase("asking");
            expect(atomRegistry.get(websiteRowAtom)).toBe(false);
          })
        );

        expect(atomRegistry.get(websiteRowAtom)).toBe(false);
      }).pipe(Effect.provide(AtomRegistry.layer))
  );
});

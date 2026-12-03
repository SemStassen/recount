import { it } from "@effect/vitest";
import { Icons } from "@recount/ui/icons";
import { Deferred, Effect, Fiber } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, vi } from "vite-plus/test";

import { defineAction } from "../../src/action/action.ts";
import { isActionPendingAtom } from "../../src/action/pending-action-runs.ts";
import { runAction } from "../../src/action/run-action.ts";
import { confirmationDialogAtom } from "../../src/runtime/confirmation.ts";
import type { ConfirmationQuestion } from "../../src/runtime/confirmation.ts";
import {
  makeActionTestLayer,
  ownerWorkspaceMember,
} from "../harness/action.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

interface TestRecord {
  readonly id: string;
  readonly isLocked: boolean;
}

const website: TestRecord = { id: "website", isLocked: false };

const deleteQuestion: ConfirmationQuestion = {
  title: "Delete record",
  description: "Deleted records are permanently lost.",
  confirmLabel: "Delete record",
};

const makeDeleteRecordAction = (
  gate: Deferred.Deferred<boolean>,
  started: Array<string>
) => {
  const deleteRecordAction = defineAction<TestRecord>({
    id: "record.delete",
    label: "Delete record",
    icon: Icons.Delete,
    isAvailable: (record) => !record.isLocked,
    confirmation: () => ({ ...deleteQuestion }),
    run: (record) =>
      Effect.sync(() => {
        started.push(record.id);
      }).pipe(Effect.andThen(Deferred.await(gate))),
  });

  return deleteRecordAction;
};

const dialogStatus = AtomRegistry.AtomRegistry.pipe(
  Effect.map((atomRegistry) => atomRegistry.get(confirmationDialogAtom).status)
);

const isPending = AtomRegistry.AtomRegistry.pipe(
  Effect.map((atomRegistry) =>
    atomRegistry.get(isActionPendingAtom("record.delete:website"))
  )
);

const answer = Effect.fnUntraced(function* (status: "pending" | "closed") {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;
  const state = atomRegistry.get(confirmationDialogAtom);

  if (state.question !== null) {
    atomRegistry.set(confirmationDialogAtom, {
      status,
      question: state.question,
    });
  }
});

const startRun = (
  action: ReturnType<typeof makeDeleteRecordAction>,
  record: TestRecord
) =>
  runAction(action, record, ownerWorkspaceMember).pipe(
    Effect.forkChild({ startImmediately: true })
  );

const { actionTestLayer } = makeActionTestLayer();

describe(runAction, () => {
  it.effect(
    "asks, runs after a yes, and keeps the dialog busy until the run ends",
    () =>
      Effect.gen(function* () {
        const gate = yield* Deferred.make<boolean>();
        const started: Array<string> = [];

        const run = yield* startRun(
          makeDeleteRecordAction(gate, started),
          website
        );

        expect(yield* dialogStatus).toBe("asking");
        expect(yield* isPending).toBe(false);
        expect(started).toStrictEqual([]);

        yield* answer("pending");

        expect(started).toStrictEqual(["website"]);
        expect(yield* isPending).toBe(true);
        expect(yield* dialogStatus).toBe("pending");

        yield* Deferred.succeed(gate, true);
        yield* Fiber.join(run);

        expect(yield* isPending).toBe(false);
        expect(yield* dialogStatus).toBe("closed");
      }).pipe(Effect.provide(actionTestLayer))
  );

  it.effect("writes nothing when the person cancels", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const started: Array<string> = [];

      const run = yield* startRun(
        makeDeleteRecordAction(gate, started),
        website
      );

      yield* answer("closed");
      yield* Fiber.join(run);

      expect(started).toStrictEqual([]);
      expect(yield* isPending).toBe(false);
    }).pipe(Effect.provide(actionTestLayer))
  );

  it.effect("goes on when the person closes the busy dialog", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const started: Array<string> = [];

      const run = yield* startRun(
        makeDeleteRecordAction(gate, started),
        website
      );

      yield* answer("pending");
      yield* answer("closed");

      expect(yield* isPending).toBe(true);

      yield* Deferred.succeed(gate, true);
      yield* Fiber.join(run);

      expect(started).toStrictEqual(["website"]);
      expect(yield* dialogStatus).toBe("closed");
    }).pipe(Effect.provide(actionTestLayer))
  );

  it.effect(
    "drops a second run of the same action on the same record without asking",
    () =>
      Effect.gen(function* () {
        const gate = yield* Deferred.make<boolean>();
        const started: Array<string> = [];
        const deleteRecordAction = makeDeleteRecordAction(gate, started);
        const first = yield* startRun(deleteRecordAction, website);

        yield* answer("pending");
        yield* answer("closed");

        const second = yield* startRun(deleteRecordAction, website);

        yield* Fiber.join(second);

        expect(yield* dialogStatus).toBe("closed");

        yield* Deferred.succeed(gate, true);
        yield* Fiber.join(first);

        expect(started).toStrictEqual(["website"]);
      }).pipe(Effect.provide(actionTestLayer))
  );

  it.effect("does nothing when the action is not available", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const started: Array<string> = [];

      const run = yield* startRun(makeDeleteRecordAction(gate, started), {
        ...website,
        isLocked: true,
      });

      yield* Fiber.join(run);

      expect(started).toStrictEqual([]);
      expect(yield* dialogStatus).toBe("closed");
    }).pipe(Effect.provide(actionTestLayer))
  );
});

import { it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect } from "vite-plus/test";

import {
  askConfirmation,
  confirmationDialogAtom,
} from "../../src/runtime/confirmation.ts";
import type { ConfirmationQuestion } from "../../src/runtime/confirmation.ts";

const deleteWebsite: ConfirmationQuestion = {
  title: "Delete Website",
  description: "Deleted projects are permanently lost.",
  confirmLabel: "Delete project",
};

const deleteMobileApp: ConfirmationQuestion = {
  ...deleteWebsite,
  title: "Delete Mobile app",
};

const startQuestion = (question: ConfirmationQuestion) =>
  askConfirmation(question).pipe(
    Effect.scoped,
    Effect.forkChild({ startImmediately: true })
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

const dialogStatus = AtomRegistry.AtomRegistry.pipe(
  Effect.map((atomRegistry) => atomRegistry.get(confirmationDialogAtom).status)
);

describe(askConfirmation, () => {
  it.effect("answers yes when the person confirms", () =>
    Effect.gen(function* () {
      const asked = yield* startQuestion(deleteWebsite);

      expect(yield* dialogStatus).toBe("asking");

      yield* answer("pending");

      expect(yield* Fiber.join(asked)).toBe(true);
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("answers no when the person cancels", () =>
    Effect.gen(function* () {
      const asked = yield* startQuestion(deleteWebsite);

      yield* answer("closed");

      expect(yield* Fiber.join(asked)).toBe(false);
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("answers the first question no when a second is asked", () =>
    Effect.gen(function* () {
      const first = yield* startQuestion(deleteWebsite);
      const second = yield* startQuestion(deleteMobileApp);

      expect(yield* Fiber.join(first)).toBe(false);

      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      expect(atomRegistry.get(confirmationDialogAtom)).toStrictEqual({
        status: "asking",
        question: deleteMobileApp,
      });

      yield* answer("pending");

      expect(yield* Fiber.join(second)).toBe(true);
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("keeps the dialog pending until its scope closes", () =>
    Effect.gen(function* () {
      const atomRegistry = yield* AtomRegistry.AtomRegistry;

      yield* Effect.gen(function* () {
        const asked = yield* askConfirmation(deleteWebsite).pipe(
          Effect.forkChild({ startImmediately: true })
        );

        yield* answer("pending");

        expect(yield* Fiber.join(asked)).toBe(true);
        expect(yield* dialogStatus).toBe("pending");
      }).pipe(Effect.scoped);

      expect(atomRegistry.get(confirmationDialogAtom)).toStrictEqual({
        status: "closed",
        question: deleteWebsite,
      });
    }).pipe(Effect.provide(AtomRegistry.layer))
  );

  it.effect("closes the dialog when the asking fiber is interrupted", () =>
    Effect.gen(function* () {
      const asked = yield* startQuestion(deleteWebsite);

      yield* Fiber.interrupt(asked);

      expect(yield* dialogStatus).toBe("closed");
    }).pipe(Effect.provide(AtomRegistry.layer))
  );
});

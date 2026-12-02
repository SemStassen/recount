import { Cause, Effect, Exit, Schema } from "effect";

import type { PartialFailureMessages } from "#lib/failure-message.ts";
import { makeExitToast } from "#lib/make-exit-toast.ts";
import type { ExitToastOptions } from "#lib/make-exit-toast.ts";

import { reportFailure } from "./runtime.ts";
import { Toaster } from "./ui-services.ts";

export class ToastedFailure extends Schema.TaggedError<ToastedFailure>()(
  "ToastedFailure",
  {}
) {}

export const showExitToast = Effect.fnUntraced(function* <
  A,
  E,
  const M extends PartialFailureMessages<E>,
>(exit: Exit.Exit<A, E>, options: ExitToastOptions<A, E, M>) {
  if (Exit.isFailure(exit)) {
    yield* reportFailure(exit.cause, options.errorMessages ?? {});
  }

  const toast = makeExitToast(exit, options);

  if (toast !== undefined) {
    const toaster = yield* Toaster;

    yield* toaster.add(toast);
  }
});

export const withExitToast = Effect.fnUntraced(function* <
  A,
  E,
  R,
  const M extends PartialFailureMessages<E>,
>(effect: Effect.Effect<A, E, R>, options: ExitToastOptions<A, E, M>) {
  const exit = yield* Effect.exit(effect);

  yield* showExitToast(exit, options);

  if (Exit.isSuccess(exit)) {
    return exit.value;
  }

  if (Cause.hasInterruptsOnly(exit.cause)) {
    return yield* Effect.interrupt;
  }

  return yield* new ToastedFailure();
});

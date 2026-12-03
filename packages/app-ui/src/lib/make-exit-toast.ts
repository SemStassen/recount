import { Cause, Exit, Predicate } from "effect";

import { failureMessage } from "./failure-message.ts";
import type {
  FailureMessages,
  PartialFailureMessages,
} from "./failure-message.ts";

export interface ToastContent {
  readonly type: "success" | "error";
  readonly title: string;
  readonly description?: string;
}

export interface ExitToastOptions<A, E, M> {
  /** Shown when the operation succeeds, as a title or made from the result. Leave it out, or return `undefined`, when the result is visible, such as a closed dialog. */
  readonly success?: string | ((value: A) => ToastContent | undefined);
  readonly failure: string;
  /** Text for the operation's own errors. Other errors get the shared text. */
  readonly errorMessages?: FailureMessages<E, M>;
}

export const makeExitToast = <A, E, const M extends PartialFailureMessages<E>>(
  exit: Exit.Exit<A, E>,
  { success, failure, errorMessages }: ExitToastOptions<A, E, M>
): ToastContent | undefined =>
  Exit.match(exit, {
    onSuccess: (value) => {
      if (Predicate.isString(success)) {
        return { type: "success", title: success };
      }

      return success?.(value);
    },
    onFailure: (cause) =>
      // Effect reports a canceled fiber (such as a superseded request or HMR) as an interrupt-only failure.
      Cause.hasInterruptsOnly(cause)
        ? undefined
        : {
            type: "error",
            title: failure,
            description: failureMessage(cause, errorMessages),
          },
  });

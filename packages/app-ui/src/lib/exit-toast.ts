import { Exit } from "effect";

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

export interface ExitToastOptions<E, M> {
  /** Shown when the operation succeeds. Leave it out when the result is visible, such as a closed dialog. */
  readonly success?: string;
  readonly failure: string;
  /** Text for the operation's own errors. Other errors get the shared text. */
  readonly errorMessages?: FailureMessages<E, M>;
}

export const exitToast = <A, E, const M extends PartialFailureMessages<E>>(
  exit: Exit.Exit<A, E>,
  { success, failure, errorMessages }: ExitToastOptions<E, M>
): ToastContent | undefined =>
  Exit.match(exit, {
    onSuccess: () =>
      success === undefined ? undefined : { type: "success", title: success },
    onFailure: (cause) => ({
      type: "error",
      title: failure,
      description: failureMessage(cause, errorMessages),
    }),
  });

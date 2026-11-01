import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { failureMessage } from "#lib/failure-message.ts";
import type {
  FailureMessages,
  PartialFailureMessages,
} from "#lib/failure-message.ts";

interface ExitToast<E, M> {
  /** Shown when the operation succeeds. Leave it out when the result is visible, such as a closed dialog. */
  readonly success?: string;
  readonly failure: string;
  /** Text for the operation's own errors. Other errors get the shared text. */
  readonly errorMessages?: FailureMessages<E, M>;
}

/** Returns a function that reports an operation's Exit in a toast. */
export function useExitToast() {
  const toastManager = useToastManager();

  return <A, E, const M extends PartialFailureMessages<E>>(
    exit: Exit.Exit<A, E>,
    { success, failure, errorMessages }: ExitToast<E, M>
  ) => {
    Exit.match(exit, {
      onSuccess: () => {
        if (success !== undefined) {
          toastManager.add({ type: "success", title: success });
        }
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: failure,
          description: failureMessage(cause, errorMessages),
        });
      },
    });
  };
}

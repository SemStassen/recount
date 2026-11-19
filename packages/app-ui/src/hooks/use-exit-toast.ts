import { useToastManager } from "@recount/ui/toast";
import type { Exit } from "effect";

import { exitToast } from "#lib/exit-toast.ts";
import type { ExitToastOptions } from "#lib/exit-toast.ts";
import type { PartialFailureMessages } from "#lib/failure-message.ts";

export function useExitToast() {
  const toastManager = useToastManager();

  return <A, E, const M extends PartialFailureMessages<E>>(
    exit: Exit.Exit<A, E>,
    options: ExitToastOptions<E, M>
  ) => {
    const toast = exitToast(exit, options);

    if (toast !== undefined) {
      toastManager.add(toast);
    }
  };
}

export type ExitToast = ReturnType<typeof useExitToast>;

import { useToastManager } from "@recount/ui/toast";
import { useRouter } from "@tanstack/react-router";
import { Cause, Effect, ErrorReporter } from "effect";

import { confirmDialogLayer } from "#components/confirm-dialog.tsx";
import type { ActionId, ActionRun } from "#lib/action.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { Navigation, Toasts } from "#runtime/action-services.ts";
import { appRuntime } from "#runtime/runtime.ts";

export function useRunAction() {
  const router = useRouter();
  const toastManager = useToastManager();

  return (id: ActionId, run: ActionRun) => {
    appRuntime.runFork(
      run.pipe(
        Effect.tapCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.void
            : Effect.gen(function* () {
                const toasts = yield* Toasts;

                yield* ErrorReporter.report(cause);

                yield* toasts.add({
                  type: "error",
                  title: failureMessage(cause),
                });
              })
        ),
        Effect.provide(confirmDialogLayer),
        Effect.provideService(Navigation, {
          navigate: (options) =>
            Effect.promise(async () => {
              await router.navigate(options);
            }),
        }),
        Effect.provideService(Toasts, {
          add: (toast) =>
            Effect.sync(() => {
              toastManager.add(toast);
            }),
        }),
        Effect.annotateLogs({ action: id }),
        Effect.withSpan("action", { attributes: { id } })
      )
    );
  };
}

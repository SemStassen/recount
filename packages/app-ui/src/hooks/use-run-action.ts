import { useToastManager } from "@recount/ui/toast";
import { useRouter } from "@tanstack/react-router";
import { Cause, Effect, ErrorReporter } from "effect";

import { useConfirmDialog } from "#components/confirm-dialog.tsx";
import type { ActionId, ActionRun } from "#lib/action.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { Confirm, Navigation, Toasts } from "#runtime/action-services.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { useWorkspaceId } from "./use-workspace-id.ts";

export function useRunAction() {
  const router = useRouter();
  const toastManager = useToastManager();
  const confirm = useConfirmDialog();
  const workspaceId = useWorkspaceId();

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
        Effect.provideService(CurrentWorkspace, { id: workspaceId }),
        Effect.provideService(Confirm, confirm),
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

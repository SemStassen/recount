import { useToastManager } from "@recount/ui/toast";
import { useRouter } from "@tanstack/react-router";
import { Cause, Effect, ErrorReporter, Ref } from "effect";

import { withActionRun } from "#atoms/action-run.ts";
import { useConfirmDialog } from "#components/confirm-dialog.tsx";
import type { Action } from "#lib/action.ts";
import { failureMessage } from "#lib/failure-message.ts";
import type { ActionConfirmation } from "#runtime/action-services.ts";
import { Confirm, Navigation, Toasts } from "#runtime/action-services.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { useActionViewer } from "./use-action-viewer.ts";

export function useRunAction() {
  const router = useRouter();
  const toastManager = useToastManager();
  const confirmDialog = useConfirmDialog();
  const viewer = useActionViewer();

  return <Subject>(action: Action<Subject>, subject: Subject) => {
    if (!action.isAvailable(subject, viewer)) {
      return;
    }

    appRuntime.runFork(
      withActionRun(action.runKey(subject), (actionRun) =>
        Effect.gen(function* () {
          const closeConfirmDialog = yield* Ref.make(Effect.void);

          yield* action.run(subject, viewer).pipe(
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
            Effect.provideService(CurrentWorkspace, {
              id: viewer.workspace.id,
            }),
            Effect.provideService(Confirm, {
              ask: Effect.fnUntraced(function* (
                confirmation: ActionConfirmation
              ) {
                yield* actionRun.setPhase("asking");

                const answer = yield* confirmDialog.ask(confirmation);

                yield* Ref.set(closeConfirmDialog, answer.close);
                yield* actionRun.setPhase("working");

                return answer.isConfirmed;
              }),
            }),
            Effect.provideService(Navigation, {
              navigateTo: (options) =>
                Effect.promise(async () => {
                  await router.navigate(options);
                }),
              navigateAwayFrom: (from, to) =>
                Effect.promise(async () => {
                  if (router.matchRoute(from) !== false) {
                    await router.navigate(to);
                  }
                }),
            }),
            Effect.provideService(Toasts, {
              add: (toast) =>
                Effect.sync(() => {
                  toastManager.add(toast);
                }),
            }),
            Effect.ensuring(Effect.flatten(Ref.get(closeConfirmDialog)))
          );
        })
      ).pipe(
        Effect.annotateLogs({ action: action.id }),
        Effect.withSpan("action", { attributes: { id: action.id } })
      )
    );
  };
}

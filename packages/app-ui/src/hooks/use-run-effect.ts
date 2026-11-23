import { useToastManager } from "@recount/ui/toast";
import { useMatch, useRouter } from "@tanstack/react-router";
import { Cause, Effect, ErrorReporter, Ref } from "effect";
import type { Exit } from "effect";

import { useConfirmDialog } from "#components/confirm-dialog.tsx";
import { failureMessage } from "#lib/failure-message.ts";
import { workspaceRoute } from "#lib/workspace-route.ts";
import type {
  ActionConfirmation,
  ActionServices,
} from "#runtime/action-services.ts";
import { Confirm, Navigation, Toasts } from "#runtime/action-services.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";
import { appRuntime } from "#runtime/runtime.ts";

const outsideWorkspace = {
  get id(): never {
    throw new Error("A Workspace write ran outside a Workspace.");
  },
};

export function useRunEffect() {
  const router = useRouter();
  const toastManager = useToastManager();
  const confirmDialog = useConfirmDialog();

  const workspaceMatch = useMatch({
    from: workspaceRoute.id,
    shouldThrow: false,
  });

  const currentWorkspace =
    workspaceMatch === undefined
      ? outsideWorkspace
      : { id: workspaceMatch.context.workspaceId };

  return async <A>(
    effect: Effect.Effect<A, never, ActionServices>
  ): Promise<Exit.Exit<A>> =>
    await appRuntime.runPromiseExit(
      Effect.gen(function* () {
        const closeConfirmDialog = yield* Ref.make(Effect.void);

        return yield* effect.pipe(
          Effect.tapCause((cause) => {
            if (Cause.hasInterruptsOnly(cause)) {
              return Effect.void;
            }

            toastManager.add({ type: "error", title: failureMessage(cause) });

            return ErrorReporter.report(cause);
          }),
          Effect.provideService(CurrentWorkspace, currentWorkspace),
          Effect.provideService(Confirm, {
            ask: Effect.fnUntraced(function* (
              confirmation: ActionConfirmation
            ) {
              const answer = yield* confirmDialog.ask(confirmation);

              yield* Ref.set(closeConfirmDialog, answer.close);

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
    );
}

import { useRouter } from "@tanstack/react-router";
import { Cause, Effect, Option, Ref, Schema } from "effect";
import type { Exit } from "effect";

import { useConfirmDialog } from "#components/confirm-dialog.tsx";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { failureMessage } from "#lib/failure-message.ts";

import { appToastManager } from "./app-toast-manager.ts";
import { CurrentWorkspace } from "./current-workspace.ts";
import { appRuntime, reportUnexpectedCause } from "./runtime.ts";
import type {
  ConfirmationPrompt,
  UiServices,
  UserUiServices,
} from "./ui-services.ts";
import {
  Confirmation,
  HandledFailure,
  Navigation,
  Toaster,
} from "./ui-services.ts";

const isHandledFailure = (cause: Cause.Cause<HandledFailure>): boolean =>
  Option.isSome(
    Cause.findErrorOption(cause).pipe(Option.filter(Schema.is(HandledFailure)))
  );

const runWithUserUiServices = Effect.fnUntraced(function* <A>(
  effect: Effect.Effect<A, HandledFailure, UserUiServices>,
  confirmDialog: ReturnType<typeof useConfirmDialog>,
  router: ReturnType<typeof useRouter>
) {
  const closeConfirmDialog = yield* Ref.make(Effect.void);

  return yield* effect.pipe(
    Effect.tapCause((cause) =>
      Cause.hasInterruptsOnly(cause) || isHandledFailure(cause)
        ? Effect.void
        : Effect.sync(() => {
            appToastManager.add({
              type: "error",
              title: failureMessage(cause),
            });
          }).pipe(Effect.andThen(reportUnexpectedCause(cause)))
    ),
    Effect.provideService(Confirmation, {
      ask: Effect.fnUntraced(function* (confirmation: ConfirmationPrompt) {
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
    Effect.provideService(Toaster, {
      add: (toast) =>
        Effect.sync(() => {
          appToastManager.add(toast);
        }),
    }),
    Effect.ensuring(Effect.flatten(Ref.get(closeConfirmDialog)))
  );
});

export function useRunUserEffect() {
  const router = useRouter();
  const confirmDialog = useConfirmDialog();

  return async <A>(
    effect: Effect.Effect<A, HandledFailure, UserUiServices>
  ): Promise<Exit.Exit<A, HandledFailure>> =>
    await appRuntime.runPromiseExit(
      runWithUserUiServices(effect, confirmDialog, router)
    );
}

export function useRunWorkspaceEffect() {
  const runUserEffect = useRunUserEffect();
  const workspaceId = useWorkspaceId();

  return async <A>(
    effect: Effect.Effect<A, HandledFailure, UiServices>
  ): Promise<Exit.Exit<A, HandledFailure>> =>
    await runUserEffect(
      effect.pipe(Effect.provideService(CurrentWorkspace, { id: workspaceId }))
    );
}

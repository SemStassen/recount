import { useRouter } from "@tanstack/react-router";
import { Cause, Effect, Ref } from "effect";
import type { Exit } from "effect";
import { useState } from "react";

import { useConfirmDialog } from "#components/confirm-dialog.tsx";
import type { ConfirmDialog } from "#components/confirm-dialog.tsx";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { failureMessage } from "#lib/failure-message.ts";

import { CurrentWorkspace } from "./current-workspace.ts";
import { appRuntime, reportFailure } from "./runtime.ts";
import type {
  ConfirmationPrompt,
  UserUiServices,
  WorkspaceUiServices,
} from "./ui-services.ts";
import { Confirmation, Navigation, Toaster } from "./ui-services.ts";
import type { ToastedFailure } from "./with-exit-toast.ts";

type RunRouter = Pick<ReturnType<typeof useRouter>, "navigate" | "matchRoute">;

export const runWithUserUiServices = Effect.fnUntraced(function* <A>(
  effect: Effect.Effect<A, ToastedFailure, UserUiServices>,
  confirmDialog: ConfirmDialog,
  router: RunRouter
) {
  const closeConfirmDialog = yield* Ref.make(Effect.void);

  return yield* effect.pipe(
    Effect.tapCause((cause) =>
      Cause.hasInterruptsOnly(cause) || Cause.hasFails(cause)
        ? Effect.void
        : Toaster.pipe(
            Effect.flatMap((toaster) =>
              toaster.add({
                type: "error",
                title: failureMessage(cause),
              })
            ),
            Effect.andThen(reportFailure(cause))
          )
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
      isOnRoute: (options) =>
        Effect.sync(() => router.matchRoute(options) !== false),
    }),
    Effect.ensuring(Effect.flatten(Ref.get(closeConfirmDialog)))
  );
});

export function useRunUserEffect() {
  const router = useRouter();
  const confirmDialog = useConfirmDialog();
  const [pendingCount, setPendingCount] = useState(0);

  const runEffect = async <A>(
    effect: Effect.Effect<A, ToastedFailure, UserUiServices>
  ): Promise<Exit.Exit<A, ToastedFailure>> => {
    setPendingCount((count) => count + 1);

    try {
      return await appRuntime.runPromiseExit(
        runWithUserUiServices(effect, confirmDialog, router)
      );
    } finally {
      setPendingCount((count) => count - 1);
    }
  };

  return [runEffect, pendingCount > 0] as const;
}

export function useRunWorkspaceEffect() {
  const [runUserEffect, isPending] = useRunUserEffect();
  const workspaceId = useWorkspaceId();

  const runEffect = async <A>(
    effect: Effect.Effect<A, ToastedFailure, WorkspaceUiServices>
  ): Promise<Exit.Exit<A, ToastedFailure>> =>
    await runUserEffect(
      effect.pipe(Effect.provideService(CurrentWorkspace, { id: workspaceId }))
    );

  return [runEffect, isPending] as const;
}

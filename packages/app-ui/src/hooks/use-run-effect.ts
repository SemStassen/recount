import { useToastManager } from "@recount/ui/toast";
import { useMatch, useRouter } from "@tanstack/react-router";
import { Cause, Effect, Ref } from "effect";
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
import { appRuntime, reportUnexpectedCause } from "#runtime/runtime.ts";

const noWorkspace = {
  get id(): never {
    throw new Error("A Workspace write ran outside a Workspace.");
  },
};

export type RunServices<IsOutsideWorkspace extends boolean> = [
  IsOutsideWorkspace,
] extends [false]
  ? ActionServices
  : Exclude<ActionServices, CurrentWorkspace>;

interface RunScope<IsOutsideWorkspace extends boolean> {
  readonly outsideWorkspace?: IsOutsideWorkspace | undefined;
}

export function useRunEffect<const IsOutsideWorkspace extends boolean = false>(
  scope?: RunScope<IsOutsideWorkspace>
) {
  const router = useRouter();
  const toastManager = useToastManager();
  const confirmDialog = useConfirmDialog();

  const workspaceId = useMatch({
    from: workspaceRoute.id,
    shouldThrow: scope?.outsideWorkspace !== true,
    select: (match) => match.context.workspaceId,
  });

  const currentWorkspace =
    workspaceId === undefined ? noWorkspace : { id: workspaceId };

  return async <A>(
    effect: Effect.Effect<A, never, RunServices<IsOutsideWorkspace>>
  ): Promise<Exit.Exit<A>> =>
    await appRuntime.runPromiseExit(
      Effect.gen(function* () {
        const closeConfirmDialog = yield* Ref.make(Effect.void);
        const run: Effect.Effect<A, never, ActionServices> = effect;

        return yield* run.pipe(
          Effect.tapCause((cause) =>
            Cause.hasInterruptsOnly(cause)
              ? Effect.void
              : Effect.sync(() => {
                  toastManager.add({
                    type: "error",
                    title: failureMessage(cause),
                  });
                }).pipe(Effect.andThen(reportUnexpectedCause(cause)))
          ),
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

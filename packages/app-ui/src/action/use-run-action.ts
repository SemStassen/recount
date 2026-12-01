import { Effect } from "effect";

import { useWorkspaceAtomSuspense } from "#atoms/use-workspace-atom.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import type { ConfirmationPrompt } from "#runtime/ui-services.ts";
import { Confirm } from "#runtime/ui-services.ts";
import { useRunEffect } from "#runtime/use-run-effect.ts";

import { withActionRun } from "./action-runs.ts";
import type { Action, ActionViewer } from "./action.ts";

export function useRunAction() {
  const runEffect = useRunEffect();

  const viewer: ActionViewer = {
    self: useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery),
    workspace: useWorkspace(),
  };

  return {
    isAvailable: <Subject>(action: Action<Subject>, subject: Subject) =>
      action.isAvailable(subject, viewer),
    run: <Subject>(action: Action<Subject>, subject: Subject) => {
      if (!action.isAvailable(subject, viewer)) {
        return;
      }

      void runEffect(
        withActionRun(action.runKey(subject), (actionRun) =>
          Effect.gen(function* () {
            const confirm = yield* Confirm;

            yield* action.run(subject, viewer).pipe(
              Effect.provideService(Confirm, {
                ask: Effect.fnUntraced(function* (
                  confirmation: ConfirmationPrompt
                ) {
                  yield* actionRun.setPhase("confirming");

                  const isConfirmed = yield* confirm.ask(confirmation);

                  yield* actionRun.setPhase("pending");

                  return isConfirmed;
                }),
              })
            );
          })
        ).pipe(
          Effect.annotateLogs({ action: action.id }),
          Effect.withSpan("action", { attributes: { id: action.id } })
        )
      );
    },
  };
}

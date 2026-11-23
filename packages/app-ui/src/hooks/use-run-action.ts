import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { withActionRun } from "#atoms/action-run.ts";
import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import type { Action, ActionViewer } from "#lib/action.ts";
import type { ActionConfirmation } from "#runtime/action-services.ts";
import { Confirm } from "#runtime/action-services.ts";

import { useRunEffect } from "./use-run-effect.ts";
import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";
import { useWorkspace } from "./use-workspace.ts";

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
                  confirmation: ActionConfirmation
                ) {
                  yield* actionRun.setPhase("asking");

                  const isConfirmed = yield* confirm.ask(confirmation);

                  yield* actionRun.setPhase("working");

                  return isConfirmed;
                }),
              })
            );
          })
        ).pipe(
          Effect.provideService(AtomRegistry.AtomRegistry, appAtomRegistry),
          Effect.annotateLogs({ action: action.id }),
          Effect.withSpan("action", { attributes: { id: action.id } })
        )
      );
    },
  };
}

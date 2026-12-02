import { Effect } from "effect";
import { createContext, use, useMemo } from "react";
import type { ReactNode } from "react";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import type { ConfirmationPrompt } from "#runtime/ui-services.ts";
import { Confirmation } from "#runtime/ui-services.ts";
import { useRunWorkspaceEffect } from "#runtime/use-run-effect.ts";

import { withActionRun } from "./action-runs.ts";
import type { Action, ActionViewer } from "./action.ts";

export interface ActionRunner {
  readonly isAvailable: <Subject>(
    action: Action<Subject>,
    subject: Subject
  ) => boolean;
  readonly run: <Subject>(action: Action<Subject>, subject: Subject) => void;
}

const ActionRunnerContext = createContext<ActionRunner | null>(null);

interface ActionProviderProps {
  readonly children: ReactNode;
}

export function ActionProvider({ children }: ActionProviderProps) {
  const runEffect = useRunWorkspaceEffect();
  const self = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);
  const workspace = useWorkspace();

  const runner = useMemo<ActionRunner>(() => {
    const viewer: ActionViewer = { self, workspace };

    return {
      isAvailable: (action, subject) => action.isAvailable(subject, viewer),
      run: (action, subject) => {
        if (!action.isAvailable(subject, viewer)) {
          return;
        }

        void runEffect(
          withActionRun(action.runKey(subject), (actionRun) =>
            Effect.gen(function* () {
              const confirmation = yield* Confirmation;

              yield* action.run(subject, viewer).pipe(
                Effect.provideService(Confirmation, {
                  ask: Effect.fnUntraced(function* (
                    prompt: ConfirmationPrompt
                  ) {
                    yield* actionRun.setPhase("confirming");

                    const isConfirmed = yield* confirmation.ask(prompt);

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
  }, [runEffect, self, workspace]);

  return <ActionRunnerContext value={runner}>{children}</ActionRunnerContext>;
}

export function useActionRunner(): ActionRunner {
  const runner = use(ActionRunnerContext);

  if (runner === null) {
    throw new Error("ActionProvider has not been provided.");
  }

  return runner;
}

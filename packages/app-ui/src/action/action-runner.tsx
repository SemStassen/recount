import { Effect } from "effect";
import { createContext, use, useMemo } from "react";
import type { ReactNode } from "react";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import type { ConfirmationPrompt } from "#runtime/ui-services.ts";
import { Confirmation } from "#runtime/ui-services.ts";
import { useRunWorkspaceEffect } from "#runtime/use-run-effect.ts";

import { withActionRun } from "./action-runs.ts";
import type { Action } from "./action.ts";

export interface ActionRunner {
  readonly isAvailable: <Subject>(
    action: Action<Subject>,
    subject: Subject
  ) => boolean;
  readonly run: <Subject>(action: Action<Subject>, subject: Subject) => void;
}

const ActionRunnerContext = createContext<ActionRunner | null>(null);

interface ActionRunnerProviderProps {
  readonly children: ReactNode;
}

const runTrackedAction = Effect.fnUntraced(function* <Subject>(
  action: Action<Subject>,
  subject: Subject
) {
  yield* withActionRun(action.runKey(subject), (actionRun) =>
    Effect.gen(function* () {
      const confirmation = yield* Confirmation;

      yield* action.run(subject).pipe(
        Effect.provideService(Confirmation, {
          ask: Effect.fnUntraced(function* (prompt: ConfirmationPrompt) {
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
  );
});

export function ActionRunnerProvider({ children }: ActionRunnerProviderProps) {
  const [runEffect] = useRunWorkspaceEffect();

  const selfWorkspaceMember = useWorkspaceQuerySuspense(
    getSelfWorkspaceMemberQuery
  );

  const runner = useMemo<ActionRunner>(
    () => ({
      isAvailable: (action, subject) =>
        action.isAvailable(subject, selfWorkspaceMember),
      run: (action, subject) => {
        if (!action.isAvailable(subject, selfWorkspaceMember)) {
          return;
        }

        void runEffect(runTrackedAction(action, subject));
      },
    }),
    [runEffect, selfWorkspaceMember]
  );

  return <ActionRunnerContext value={runner}>{children}</ActionRunnerContext>;
}

export function useActionRunner(): ActionRunner {
  const runner = use(ActionRunnerContext);

  if (runner === null) {
    throw new Error("ActionRunnerProvider has not been provided.");
  }

  return runner;
}

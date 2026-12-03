import { createContext, use, useMemo } from "react";
import type { ReactNode } from "react";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { useWorkspaceRunner } from "#runtime/use-runner.ts";

import type { Action } from "./action.ts";
import { runAction } from "./run-action.ts";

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

export function ActionRunnerProvider({ children }: ActionRunnerProviderProps) {
  const runEffect = useWorkspaceRunner();

  const selfWorkspaceMember = useWorkspaceQuerySuspense(
    getSelfWorkspaceMemberQuery
  );

  const runner = useMemo<ActionRunner>(
    () => ({
      isAvailable: (action, subject) =>
        action.isAvailable(subject, selfWorkspaceMember),
      run: (action, subject) => {
        void runEffect(runAction(action, subject, selfWorkspaceMember));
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

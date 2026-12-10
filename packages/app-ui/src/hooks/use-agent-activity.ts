import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import type { SpendId, TimeRange } from "@recount/kernel";
import { Effect, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useEffect, useState } from "react";

import {
  agentActivityRangeQuery,
  agentActivitySettingsQuery,
  agentRepositoriesQuery,
} from "#atoms/agent-activity.ts";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { useWorkspaceQueryValue } from "#atoms/use-workspace-query.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import type {
  AgentActivity,
  AgentActivityRangeSummary,
  AgentActivitySettings,
  AgentRepoMappingTarget,
  AgentRepositoryList,
} from "#host/agent-activity.ts";
import { usePendingRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export function useAgentActivitySettings(operations: AgentActivity) {
  const query = agentActivitySettingsQuery(operations);
  const result = useAtomValue(query);
  const refresh = useAtomRefresh(query);
  const [runEffect, isPending] = usePendingRunner(useWorkspaceRunner());

  useEffect(() => operations.onChanged(refresh), [operations, refresh]);

  const setEnabled = (isEnabled: boolean) => {
    void runEffect(
      withExitToast(operations.setSettings({ enabled: isEnabled }), {
        failure: "Couldn't save your coding agent settings",
      }).pipe(Effect.ensuring(Effect.sync(refresh)))
    );
  };

  return {
    settings: AsyncResult.getOrElse(
      result,
      (): AgentActivitySettings | null => null
    ),
    isLoading: AsyncResult.isInitial(result),
    hasError: AsyncResult.isFailure(result),
    isPending,
    setEnabled,
  };
}

export function useAgentRepositories(operations: AgentActivity) {
  const workspaceId = useWorkspaceId();
  const query = agentRepositoriesQuery(operations, workspaceId);
  const result = useAtomValue(query);
  const refresh = useAtomRefresh(query);
  const [runEffect, isPending] = usePendingRunner(useWorkspaceRunner());

  useEffect(() => operations.onChanged(refresh), [operations, refresh]);

  const setMapping = (
    repoKey: string,
    target: AgentRepoMappingTarget | null
  ) => {
    void runEffect(
      withExitToast(
        operations.setRepositoryMapping({ workspaceId, repoKey, target }),
        {
          failure: "Couldn't save the repository mapping",
        }
      ).pipe(Effect.ensuring(Effect.sync(refresh)))
    );
  };

  const value = AsyncResult.getOrElse(
    result,
    (): AgentRepositoryList | null => null
  );

  return {
    repositories: value?.repositories ?? [],
    mappings: value?.mappings ?? [],
    isLoading: AsyncResult.isInitial(result),
    isWaiting: result.waiting,
    hasError: AsyncResult.isFailure(result),
    isPending,
    setMapping,
    refresh,
  };
}

/** Non-suspending Spend IDs read for reconciling confirmed agent spend without failing the caller. */
export function useOptionalActiveSpendIds(): ReadonlyArray<SpendId> | null {
  const spendsResult = useWorkspaceQueryValue(listViewableSpendsQuery);
  const loaded = AsyncResult.value(spendsResult);

  if (Option.isNone(loaded) || Option.isNone(loaded.value)) {
    return null;
  }

  return loaded.value.value.map(({ spend }) => spend.id);
}

export function useAgentActivityRange(
  operations: AgentActivity,
  {
    range,
    activeSpendIds,
  }: {
    readonly range: TimeRange;
    readonly activeSpendIds: ReadonlyArray<SpendId> | null;
  }
) {
  const workspace = useWorkspace();

  const query = agentActivityRangeQuery(operations, {
    workspaceId: workspace.id,
    range,
    workspaceTimeZone: workspace.timeZone,
    activeSpendIds,
  });

  const result = useAtomValue(query);
  const refresh = useAtomRefresh(query);

  useEffect(() => operations.onChanged(refresh), [operations, refresh]);

  const scopeKey = `${workspace.id}:${range.start.epochMilliseconds}:${range.end.epochMilliseconds}`;

  const currentSummary = AsyncResult.getOrElse(
    result,
    (): AgentActivityRangeSummary | null => null
  );

  const [lastKnown, setLastKnown] = useState<{
    readonly scopeKey: string;
    readonly summary: AgentActivityRangeSummary;
  } | null>(null);

  if (
    currentSummary !== null &&
    (lastKnown?.scopeKey !== scopeKey || lastKnown.summary !== currentSummary)
  ) {
    setLastKnown({ scopeKey, summary: currentSummary });
  }

  const summary =
    currentSummary ??
    (lastKnown?.scopeKey === scopeKey ? lastKnown.summary : null);

  return {
    summary,
    isLoading: AsyncResult.isInitial(result) && summary === null,
    hasError: AsyncResult.isFailure(result),
    refresh,
  };
}

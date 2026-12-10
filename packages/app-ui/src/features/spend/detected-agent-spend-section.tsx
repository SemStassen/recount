import { useAtomValue } from "@effect/atom-react";
import { CreateSpendCommand } from "@recount/domain/spend";
import { canRunCommand } from "@recount/kernel";
import type { SpendId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Option } from "effect";

import { workspaceTodayAtom } from "#atoms/agent-activity.ts";
import {
  isAgentActivityPromptDismissedAtom,
  setDeviceSetting,
} from "#atoms/device-settings.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { AgentRepoMappingSelect } from "#components/agent-repo-mapping-select.tsx";
import { agentSpendConfirmDialogHandle } from "#components/agent-spend-confirm-dialog.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import {
  useAgentActivityRange,
  useAgentActivitySettings,
} from "#hooks/use-agent-activity.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { AgentRepoMappingTarget } from "#host/agent-activity.ts";
import type { AgentActivity } from "#host/agent-activity.ts";
import { useAppHost } from "#host/app-host.tsx";
import {
  formatEstimateLabel,
  formatTokenCount,
  formatWorkspaceDay,
} from "#lib/agent-activity-format.ts";
import { addCalendarDays } from "#lib/date-time.ts";
import { usePendingRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const styles = stylex.create({
  section: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
    marginBlockEnd: $spacing[4],
  },
  header: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  title: {
    margin: 0,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  description: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  actions: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  list: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  row: {
    gap: $spacing[2],
    alignItems: "center",
    borderBlockStartColor: $color.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: 1,
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingBlockStart: $spacing[2],
  },
  rowTitle: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  meta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
  },
});

interface SupportedDetectedAgentSpendProps {
  readonly operations: AgentActivity;
  readonly activeSpendIds: ReadonlyArray<SpendId>;
}

function SupportedDetectedAgentSpend({
  operations,
  activeSpendIds,
}: SupportedDetectedAgentSpendProps) {
  const workspace = useWorkspace();
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const workspaceZoneId = DateTime.zoneToString(workspace.timeZone);
  const workspaceTodayIso = useAtomValue(workspaceTodayAtom(workspaceZoneId));
  const isPromptDismissed = useAtomValue(isAgentActivityPromptDismissedAtom);
  const runWorkspaceEffect = useWorkspaceRunner();

  const [runMappingEffect, isSavingMapping] =
    usePendingRunner(runWorkspaceEffect);

  const {
    settings,
    isPending: isSavingSettings,
    setEnabled,
  } = useAgentActivitySettings(operations);

  const todayInWorkspace = DateTime.makeZonedUnsafe(
    `${workspaceTodayIso}T00:00:00`,
    {
      timeZone: workspace.timeZone,
      adjustForTimeZone: true,
    }
  );

  const range = {
    start: DateTime.toUtc(addCalendarDays(todayInWorkspace, -6)),
    end: DateTime.toUtc(addCalendarDays(todayInWorkspace, 1)),
  };

  const { summary } = useAgentActivityRange(operations, {
    range,
    activeSpendIds,
  });

  if (settings === null) {
    return null;
  }

  if (!settings.enabled) {
    if (isPromptDismissed) {
      return null;
    }

    return (
      <section {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.header)}>
          <div>
            <h2 {...stylex.props(styles.title)}>
              See the coding agent work behind your day.
            </h2>
            <p {...stylex.props(styles.description)}>
              Recount can read Claude Code and Codex logs on this device so you
              can confirm project AI spend in seconds. Prompts and code stay on
              this device.
            </p>
          </div>
          <div {...stylex.props(styles.actions)}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void runWorkspaceEffect(
                  setDeviceSetting("isAgentActivityPromptDismissed", true)
                );
              }}
            >
              Not now
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={isSavingSettings}
              onClick={() => {
                setEnabled(true);
              }}
            >
              Turn on
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (summary === null) {
    return null;
  }

  const projectById = new Map(projects.map((project) => [project.id, project]));

  const mappingByRepoKey = new Map(
    summary.mappings.map(({ repoKey, target }) => [repoKey, target])
  );

  const unmappedRepos = summary.repositories.filter((repository) => {
    const mapping = mappingByRepoKey.get(repository.repoKey);

    if (mapping === undefined) {
      return true;
    }

    return (
      AgentRepoMappingTarget.isAnyOf(["Project"])(mapping) &&
      !projectById.has(mapping.projectId)
    );
  });

  const confirmableCandidates = summary.spendCandidates.flatMap((candidate) => {
    if (candidate.eventIds.length === 0) {
      return [];
    }

    const mapping = mappingByRepoKey.get(candidate.repoKey);

    if (
      mapping === undefined ||
      !AgentRepoMappingTarget.isAnyOf(["Project"])(mapping)
    ) {
      return [];
    }

    const project = projectById.get(mapping.projectId);

    if (project === undefined) {
      return [];
    }

    return [{ candidate, project }];
  });

  if (unmappedRepos.length === 0 && confirmableCandidates.length === 0) {
    return null;
  }

  const setMapping = (
    repoKey: string,
    target: AgentRepoMappingTarget | null
  ) => {
    void runMappingEffect(
      withExitToast(
        operations.setRepositoryMapping({
          workspaceId: workspace.id,
          repoKey,
          target,
        }),
        { failure: "Couldn't save the repository mapping" }
      )
    );
  };

  return (
    <section {...stylex.props(styles.section)}>
      <div {...stylex.props(styles.header)}>
        <div>
          <h2 {...stylex.props(styles.title)}>
            Coding agent usage (last 7 days)
          </h2>
          <p {...stylex.props(styles.description)}>
            Observed on this device. Estimates use USD API list prices — add
            only usage billed separately from subscriptions.
          </p>
        </div>
      </div>

      <div {...stylex.props(styles.list)}>
        {unmappedRepos.map((repository) => (
          <div key={repository.repoKey} {...stylex.props(styles.row)}>
            <div>
              <div {...stylex.props(styles.rowTitle)}>{repository.name}</div>
              <div {...stylex.props(styles.meta)}>
                Choose a project for this repository
              </div>
            </div>
            <AgentRepoMappingSelect
              repoName={repository.name}
              value={null}
              disabled={isSavingMapping}
              onChange={(target) => {
                setMapping(repository.repoKey, target);
              }}
            />
          </div>
        ))}

        {confirmableCandidates.map(({ candidate, project }) => {
          const key = `${candidate.workspaceDay}:${candidate.repoKey}:${candidate.provider}`;

          const sessionWord =
            candidate.sessionCount === 1 ? "session" : "sessions";

          const dayLabel = formatWorkspaceDay(candidate.workspaceDay);

          return (
            <div key={key} {...stylex.props(styles.row)}>
              <div>
                <div {...stylex.props(styles.rowTitle)}>
                  <ColorDot color={project.color} size="sm" />
                  <span>{project.name}</span>
                </div>
                <div {...stylex.props(styles.meta)}>
                  {dayLabel} · {candidate.repoName} · {candidate.vendor} ·{" "}
                  {candidate.sessionCount} {sessionWord} ·{" "}
                  {formatTokenCount(candidate.tokens.totalTokens)} tokens ·{" "}
                  {formatEstimateLabel(candidate)}
                  {candidate.estimatedListPriceUsd === null
                    ? null
                    : " at API list price"}
                  {candidate.confirmedEventCount > 0
                    ? " · New usage since you added spend"
                    : null}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Add as spend for ${project.name}, ${candidate.repoName}, ${dayLabel}`}
                onClick={() => {
                  agentSpendConfirmDialogHandle.openWithPayload({
                    candidate,
                    projectId: project.id,
                    projectName: project.name,
                    shouldShowWorkspaceZone: false,
                  });
                }}
              >
                Add as spend
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function DetectedAgentSpendSection() {
  const { agentActivity } = useAppHost();
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);
  const spends = useWorkspaceQuerySuspense(listViewableSpendsQuery);

  if (
    agentActivity.kind === "unsupported" ||
    !canRunCommand(role, CreateSpendCommand) ||
    Option.isNone(spends)
  ) {
    return null;
  }

  return (
    <SupportedDetectedAgentSpend
      operations={agentActivity.operations}
      activeSpendIds={spends.value.map(({ spend }) => spend.id)}
    />
  );
}

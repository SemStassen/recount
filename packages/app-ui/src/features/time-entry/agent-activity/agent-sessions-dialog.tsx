import type { Project } from "@recount/domain/project";
import { CreateSpendCommand } from "@recount/domain/spend";
import type { TimeEntry } from "@recount/domain/time-entry";
import {
  canRunCommand,
  hasPermission,
  timeRangeContains,
} from "@recount/kernel";
import type { ProjectId, TimeRange } from "@recount/kernel";
import { Badge } from "@recount/ui/badge";
import { Button } from "@recount/ui/button";
import {
  Collapsible,
  CollapsibleIndicator,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@recount/ui/collapsible";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Duration } from "effect";

import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { AgentRepoMappingSelect } from "#components/agent-repo-mapping-select.tsx";
import { agentSpendConfirmDialogHandle } from "#components/agent-spend-confirm-dialog.tsx";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { ColorDot } from "#components/color-dot.tsx";
import {
  useAgentActivityRange,
  useOptionalActiveSpendIds,
} from "#hooks/use-agent-activity.ts";
import { useTimeFormat } from "#hooks/use-time-format.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import {
  AgentRepoMappingTarget,
  agentProviderLabels,
  unionActiveDuration,
} from "#host/agent-activity.ts";
import type {
  AgentActivity,
  AgentActivityRangeSummary,
  AgentSessionSummary,
  AgentSpendCandidate,
} from "#host/agent-activity.ts";
import {
  formatEstimateLabel,
  formatTokenCount,
  formatWorkspaceDay,
  sumAgentTokenUsage,
  sumEstimatedUsd,
} from "#lib/agent-activity-format.ts";
import { formatDuration } from "#lib/date-time-format.ts";
import { zonedDayRange } from "#lib/date-time.ts";
import { usePendingRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const styles = stylex.create({
  body: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    maxHeight: "65vh",
    overflowY: "auto",
  },
  subtitle: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
  },
  section: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  sectionTitle: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  group: {
    padding: $spacing[3],
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[2.5],
    display: "flex",
    flexDirection: "column",
  },
  row: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  titleGroup: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    minWidth: 0,
  },
  groupTitle: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  meta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
  },
  sessionsList: {
    gap: $spacing[2],
    borderBlockStartColor: $color.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: 1,
    display: "flex",
    flexDirection: "column",
    paddingBlockStart: $spacing[2],
  },
  sessionRow: {
    gap: $spacing[2],
    alignItems: "baseline",
    display: "flex",
    flexWrap: "wrap",
    fontSize: $fontSize.xs,
    justifyContent: "space-between",
  },
  spendList: {
    gap: $spacing[2],
    borderBlockStartColor: $color.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: 1,
    display: "flex",
    flexDirection: "column",
    paddingBlockStart: $spacing[2],
  },
  spendRow: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  disclaimer: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
});

function humanDurationForProject(
  timeEntries: ReadonlyArray<TimeEntry>,
  dayRange: TimeRange,
  projectId: ProjectId
): Duration.Duration {
  let totalMillis = 0;

  for (const entry of timeEntries) {
    if (
      entry.projectId === projectId &&
      timeRangeContains(dayRange, entry.interval.start)
    ) {
      totalMillis += Duration.toMillis(
        DateTime.distance(entry.interval.start, entry.interval.end)
      );
    }
  }

  return Duration.millis(totalMillis);
}

function addUnique(target: Array<string>, key: string) {
  if (!target.includes(key)) {
    target.push(key);
  }
}

function groupDayActivity(
  summary: AgentActivityRangeSummary,
  projectById: ReadonlyMap<ProjectId, Project>
) {
  const mappingByRepoKey = new Map(
    summary.mappings.map(({ repoKey, target }) => [repoKey, target])
  );

  const unmappedRepoKeys: Array<string> = [];
  const ignoredRepoKeys: Array<string> = [];
  const includedSessions: Array<AgentSessionSummary> = [];
  const sessionsByProject = new Map<ProjectId, Array<AgentSessionSummary>>();
  const candidatesByProject = new Map<ProjectId, Array<AgentSpendCandidate>>();
  const sessionsByRepo = new Map<string, Array<AgentSessionSummary>>();

  for (const session of summary.sessions) {
    const existingRepoSessions = sessionsByRepo.get(session.repoKey);

    if (existingRepoSessions === undefined) {
      sessionsByRepo.set(session.repoKey, [session]);
    } else {
      existingRepoSessions.push(session);
    }

    const mapping = mappingByRepoKey.get(session.repoKey);

    if (mapping === undefined) {
      addUnique(unmappedRepoKeys, session.repoKey);
      includedSessions.push(session);
      continue;
    }

    if (AgentRepoMappingTarget.isAnyOf(["Ignored"])(mapping)) {
      addUnique(ignoredRepoKeys, session.repoKey);
      continue;
    }

    if (!projectById.has(mapping.projectId)) {
      addUnique(unmappedRepoKeys, session.repoKey);
      includedSessions.push(session);
      continue;
    }

    includedSessions.push(session);
    const list = sessionsByProject.get(mapping.projectId);

    if (list === undefined) {
      sessionsByProject.set(mapping.projectId, [session]);
    } else {
      list.push(session);
    }
  }

  for (const candidate of summary.spendCandidates) {
    const mapping = mappingByRepoKey.get(candidate.repoKey);

    if (
      mapping === undefined ||
      !AgentRepoMappingTarget.isAnyOf(["Project"])(mapping) ||
      !projectById.has(mapping.projectId)
    ) {
      continue;
    }

    const list = candidatesByProject.get(mapping.projectId);

    if (list === undefined) {
      candidatesByProject.set(mapping.projectId, [candidate]);
    } else {
      list.push(candidate);
    }
  }

  return {
    unmappedRepoKeys,
    ignoredRepoKeys,
    includedSessions,
    sessionsByProject,
    candidatesByProject,
    sessionsByRepo,
  };
}

interface SessionBreakdownProps {
  readonly sessions: ReadonlyArray<AgentSessionSummary>;
  readonly calendarZone: DateTime.TimeZone;
  readonly canSeeMoney: boolean;
}

function SessionBreakdown({
  sessions,
  calendarZone,
  canSeeMoney,
}: SessionBreakdownProps) {
  const timeFormat = useTimeFormat();
  const sessionWord = sessions.length === 1 ? "session" : "sessions";

  return (
    <Collapsible>
      <CollapsibleTrigger>
        <span {...stylex.props(styles.meta)}>
          {sessions.length} {sessionWord}
        </span>
        <CollapsibleIndicator />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div {...stylex.props(styles.sessionsList)}>
          {sessions.map((session) => {
            const startLabel = timeFormat.time(
              DateTime.setZone(session.startedAt, calendarZone)
            );

            const endLabel = timeFormat.time(
              DateTime.setZone(session.endedAt, calendarZone)
            );

            const sessionKey = `${session.provider}:${session.sessionId}:${session.repoKey}`;

            return (
              <div key={sessionKey} {...stylex.props(styles.sessionRow)}>
                <span>
                  {agentProviderLabels[session.provider]} · {session.repoName} ·{" "}
                  {startLabel}–{endLabel} (
                  {formatDuration(session.activeDuration)})
                </span>
                <span {...stylex.props(styles.meta)}>
                  {formatTokenCount(session.tokens.totalTokens)} tokens
                  {canSeeMoney ? ` · ${formatEstimateLabel(session)}` : null}
                </span>
              </div>
            );
          })}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}

interface SpendConfirmationRowsProps {
  readonly project: Project;
  readonly candidates: ReadonlyArray<AgentSpendCandidate>;
  readonly shouldShowWorkspaceZone: boolean;
  readonly workspaceZoneLabel: string;
}

function SpendConfirmationRows({
  project,
  candidates,
  shouldShowWorkspaceZone,
  workspaceZoneLabel,
}: SpendConfirmationRowsProps) {
  if (candidates.length === 0) {
    return null;
  }

  return (
    <div {...stylex.props(styles.spendList)}>
      {candidates.map((candidate) => {
        const key = `${candidate.workspaceDay}:${candidate.repoKey}:${candidate.provider}`;
        const hasUnconfirmed = candidate.eventIds.length > 0;
        const hasConfirmed = candidate.confirmedEventCount > 0;
        const dayLabel = formatWorkspaceDay(candidate.workspaceDay);

        return (
          <div key={key} {...stylex.props(styles.spendRow)}>
            <div {...stylex.props(styles.meta)}>
              {dayLabel}
              {shouldShowWorkspaceZone
                ? ` · Workspace time zone (${workspaceZoneLabel})`
                : null}{" "}
              · {candidate.repoName} · {candidate.vendor}
              {hasUnconfirmed ? ` · ${formatEstimateLabel(candidate)}` : null}
              {hasUnconfirmed && hasConfirmed
                ? " · New usage since you added spend"
                : null}
            </div>
            {hasUnconfirmed ? (
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Add as spend for ${project.name}, ${candidate.repoName}, ${dayLabel}`}
                onClick={() => {
                  agentSpendConfirmDialogHandle.openWithPayload({
                    candidate,
                    projectId: project.id,
                    projectName: project.name,
                    shouldShowWorkspaceZone,
                  });
                }}
              >
                Add as spend
              </Button>
            ) : (
              <Badge variant="secondary">Added to spend</Badge>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface AgentSessionsDialogProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly day: DateTime.Zoned;
  readonly operations: AgentActivity;
  readonly fallbackSummary: AgentActivityRangeSummary;
  readonly timeEntries: ReadonlyArray<TimeEntry>;
}

export function AgentSessionsDialog({
  isOpen,
  onOpenChange,
  day,
  operations,
  fallbackSummary,
  timeEntries,
}: AgentSessionsDialogProps) {
  const workspace = useWorkspace();
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);
  const [runEffect, isSavingMapping] = usePendingRunner(useWorkspaceRunner());

  const canSeeMoney =
    hasPermission(role, "billing:read") && hasPermission(role, "spend:read");

  const canWriteSpend = canRunCommand(role, CreateSpendCommand);
  const optionalActiveSpendIds = useOptionalActiveSpendIds();
  const dayRange = zonedDayRange(day);

  const { summary: reconciledSummary } = useAgentActivityRange(operations, {
    range: dayRange,
    activeSpendIds: canWriteSpend ? optionalActiveSpendIds : null,
  });

  const summary = reconciledSummary ?? fallbackSummary;

  const projectById = new Map(projects.map((project) => [project.id, project]));

  const {
    unmappedRepoKeys,
    ignoredRepoKeys,
    includedSessions,
    sessionsByProject,
    candidatesByProject,
    sessionsByRepo,
  } = groupDayActivity(summary, projectById);

  const workspaceZoneLabel = DateTime.zoneToString(workspace.timeZone);

  const shouldShowWorkspaceZone =
    DateTime.zoneToString(day.zone) !== workspaceZoneLabel;

  const setMapping = (
    repoKey: string,
    target: AgentRepoMappingTarget | null
  ) => {
    void runEffect(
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

  const includedActiveDuration = unionActiveDuration(
    includedSessions.flatMap(({ activeIntervals }) => activeIntervals)
  );

  const totalTokens = sumAgentTokenUsage(
    includedSessions.map(({ tokens }) => tokens)
  );

  const totalCost = sumEstimatedUsd(includedSessions);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <AppDialogContent>
        <DialogHeader>
          <DialogTitle>Agent sessions</DialogTitle>
          <p {...stylex.props(styles.subtitle)}>
            {DateTime.format(day, {
              weekday: "long",
              month: "short",
              day: "numeric",
            })}{" "}
            · {formatDuration(includedActiveDuration)} active ·{" "}
            {includedSessions.length}{" "}
            {includedSessions.length === 1 ? "session" : "sessions"} ·{" "}
            {formatTokenCount(totalTokens.totalTokens)} tokens
            {canSeeMoney && includedSessions.length > 0
              ? ` · ${formatEstimateLabel(totalCost)}`
              : null}
          </p>
        </DialogHeader>
        <DialogBody>
          <div {...stylex.props(styles.body)}>
            {unmappedRepoKeys.length > 0 && (
              <div {...stylex.props(styles.section)}>
                <h3 {...stylex.props(styles.sectionTitle)}>
                  Choose a project for this repository
                </h3>
                {unmappedRepoKeys.map((repoKey) => {
                  const repoSessions = sessionsByRepo.get(repoKey) ?? [];
                  const repoName = repoSessions[0]?.repoName ?? repoKey;

                  const repoTokens = sumAgentTokenUsage(
                    repoSessions.map(({ tokens }) => tokens)
                  );

                  const repoCost = sumEstimatedUsd(repoSessions);

                  const repoActive = unionActiveDuration(
                    repoSessions.flatMap(
                      ({ activeIntervals }) => activeIntervals
                    )
                  );

                  return (
                    <div key={repoKey} {...stylex.props(styles.group)}>
                      <div {...stylex.props(styles.row)}>
                        <div>
                          <div {...stylex.props(styles.groupTitle)}>
                            {repoName}
                          </div>
                          <div {...stylex.props(styles.meta)}>
                            {formatDuration(repoActive)} · {repoSessions.length}{" "}
                            {repoSessions.length === 1 ? "session" : "sessions"}{" "}
                            · {formatTokenCount(repoTokens.totalTokens)} tokens
                            {canSeeMoney
                              ? ` · ${formatEstimateLabel(repoCost)}`
                              : null}
                          </div>
                        </div>
                        <AgentRepoMappingSelect
                          repoName={repoName}
                          value={null}
                          disabled={isSavingMapping}
                          onChange={(target) => {
                            setMapping(repoKey, target);
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {sessionsByProject.size > 0 && (
              <div {...stylex.props(styles.section)}>
                <h3 {...stylex.props(styles.sectionTitle)}>Projects</h3>
                {[...sessionsByProject.entries()].map(
                  ([projectId, projectSessions]) => {
                    const project = projectById.get(projectId);

                    if (project === undefined) {
                      return null;
                    }

                    const humanTime = humanDurationForProject(
                      timeEntries,
                      dayRange,
                      projectId
                    );

                    const agentActive = unionActiveDuration(
                      projectSessions.flatMap(
                        ({ activeIntervals }) => activeIntervals
                      )
                    );

                    const projectTokens = sumAgentTokenUsage(
                      projectSessions.map(({ tokens }) => tokens)
                    );

                    const projectCost = sumEstimatedUsd(projectSessions);

                    const projectCandidates =
                      candidatesByProject.get(projectId) ?? [];

                    return (
                      <div key={projectId} {...stylex.props(styles.group)}>
                        <div {...stylex.props(styles.row)}>
                          <div {...stylex.props(styles.titleGroup)}>
                            <ColorDot color={project.color} size="sm" />
                            <span {...stylex.props(styles.groupTitle)}>
                              {project.name}
                            </span>
                          </div>
                          {canSeeMoney && (
                            <span {...stylex.props(styles.meta)}>
                              {formatEstimateLabel(projectCost)}
                            </span>
                          )}
                        </div>
                        <div {...stylex.props(styles.meta)}>
                          Your time: {formatDuration(humanTime)} · Agents:{" "}
                          {formatDuration(agentActive)} ·{" "}
                          {formatTokenCount(projectTokens.totalTokens)} tokens
                        </div>
                        <SessionBreakdown
                          sessions={projectSessions}
                          calendarZone={day.zone}
                          canSeeMoney={canSeeMoney}
                        />
                        {canWriteSpend && (
                          <SpendConfirmationRows
                            project={project}
                            candidates={projectCandidates}
                            shouldShowWorkspaceZone={shouldShowWorkspaceZone}
                            workspaceZoneLabel={workspaceZoneLabel}
                          />
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            )}

            {ignoredRepoKeys.length > 0 && (
              <div {...stylex.props(styles.section)}>
                <h3 {...stylex.props(styles.sectionTitle)}>
                  Ignored repositories
                </h3>
                {ignoredRepoKeys.map((repoKey) => {
                  const repoSessions = sessionsByRepo.get(repoKey) ?? [];
                  const repoName = repoSessions[0]?.repoName ?? repoKey;

                  return (
                    <div key={repoKey} {...stylex.props(styles.row)}>
                      <span {...stylex.props(styles.meta)}>
                        {repoName} ({repoSessions.length}{" "}
                        {repoSessions.length === 1 ? "session" : "sessions"})
                      </span>
                      <AgentRepoMappingSelect
                        repoName={repoName}
                        value={AgentRepoMappingTarget.cases.Ignored.make({})}
                        disabled={isSavingMapping}
                        onChange={(target) => {
                          setMapping(repoKey, target);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {canSeeMoney && (
              <p {...stylex.props(styles.disclaimer)}>
                Estimates use USD API list prices. This is not your bill.
              </p>
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost">Close</Button>} />
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  );
}

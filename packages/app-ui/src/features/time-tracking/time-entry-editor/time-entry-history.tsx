import type { TimeEntryId } from "@recount/kernel";
import type { TimeEntryHistoryEntry } from "@recount/protocol/rpc/v1";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime, Match } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { getTimeEntryHistoryQuery } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";

interface TimeEntryHistoryProps {
  readonly timeEntryId: TimeEntryId;
  readonly zone: DateTime.TimeZone;
}

/** The Time Entry's recorded changes, newest first. */
export function TimeEntryHistory({ timeEntryId, zone }: TimeEntryHistoryProps) {
  const history = useWorkspaceAtomValue((workspaceId) =>
    getTimeEntryHistoryQuery(workspaceId, { id: timeEntryId })
  ).pipe(AsyncResult.getOrElse((): ReadonlyArray<TimeEntryHistoryEntry> => []));

  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const activities = useWorkspaceAtomValue(listActivitiesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const clock = (time: DateTime.Utc) =>
    formatTimeWithMinutes(DateTime.setZone(time, zone));

  const projectName = (id: string | null) =>
    id === null
      ? "no project"
      : (projects.find((project) => project.id === id)?.name ?? "a project");

  const activityName = (id: string | null) =>
    id === null
      ? "no activity"
      : (activities.find((activity) => activity.id === id)?.name ??
        "an activity");

  const describe = ({ change }: TimeEntryHistoryEntry) =>
    Match.valueTags(change, {
      TimerStarted: ({ startedAt }) => `Started a timer at ${clock(startedAt)}`,
      TimerStopped: ({ stoppedAt }) =>
        `Stopped the timer at ${clock(stoppedAt)}`,
      TimeEntryRecorded: ({ startedAt, stoppedAt }) =>
        `Created for ${clock(startedAt)} – ${clock(stoppedAt)}`,
      TimeEntryProjectChanged: ({ projectId }) =>
        `Moved to ${projectName(projectId)}`,
      TimeEntryActivityChanged: ({ activityId }) =>
        `Set the activity to ${activityName(activityId)}`,
      TimeEntryRescheduled: ({ startedAt, stoppedAt }) =>
        `Rescheduled to ${clock(startedAt)} – ${clock(stoppedAt)}`,
      TimeEntryDeleted: () => "Deleted",
    });

  if (history.length === 0) {
    return null;
  }

  return (
    <section {...stylex.props(styles.root)}>
      <h3 {...stylex.props(styles.heading)}>History</h3>
      <ol {...stylex.props(styles.list)}>
        {history.toReversed().map((entry) => (
          <li key={entry.position} {...stylex.props(styles.item)}>
            <span>{describe(entry)}</span>
            <span {...stylex.props(styles.meta)}>
              {entry.workspaceMemberId === null
                ? "Imported"
                : DateTime.format(DateTime.setZone(entry.occurredAt, zone), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const styles = stylex.create({
  root: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
    marginBlockStart: $spacing[6],
  },
  heading: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  list: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  item: {
    display: "flex",
    flexDirection: "column",
    fontSize: $fontSize.sm,
  },
  meta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
});

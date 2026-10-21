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

  const describeUpdate = (entry: TimeEntryHistoryEntry) => {
    const parts: Array<string> = [];

    if (entry.fromStoppedAt === null && entry.toStoppedAt !== null) {
      parts.push(`stopped the timer at ${clock(entry.toStoppedAt)}`);
    } else if (entry.toStoppedAt !== null) {
      parts.push(`moved the end to ${clock(entry.toStoppedAt)}`);
    }

    if (entry.toStartedAt !== null) {
      parts.push(`moved the start to ${clock(entry.toStartedAt)}`);
    }

    if (entry.fromProjectId !== entry.toProjectId) {
      parts.push(`moved it to ${projectName(entry.toProjectId)}`);
    }

    if (entry.fromActivityId !== entry.toActivityId) {
      parts.push(`set the activity to ${activityName(entry.toActivityId)}`);
    }

    const sentence = parts.join(", ");

    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  };

  const describeCreation = ({
    toStartedAt,
    toStoppedAt,
  }: TimeEntryHistoryEntry) => {
    if (toStartedAt === null) {
      return "Created";
    }

    return toStoppedAt === null
      ? `Started a timer at ${clock(toStartedAt)}`
      : `Created for ${clock(toStartedAt)} – ${clock(toStoppedAt)}`;
  };

  const describe = (entry: TimeEntryHistoryEntry) =>
    Match.value(entry.kind).pipe(
      Match.when("created", () => describeCreation(entry)),
      Match.when("updated", () => describeUpdate(entry)),
      Match.when("deleted", () => "Deleted"),
      Match.exhaustive
    );

  if (history.length === 0) {
    return null;
  }

  return (
    <section {...stylex.props(styles.root)}>
      <h3 {...stylex.props(styles.heading)}>History</h3>
      <ol {...stylex.props(styles.list)}>
        {history.toReversed().map((entry) => (
          <li key={entry.id} {...stylex.props(styles.item)}>
            <span>{describe(entry)}</span>
            <span {...stylex.props(styles.meta)}>
              {entry.workspaceMemberId === null
                ? "Imported"
                : DateTime.format(DateTime.setZone(entry.createdAt, zone), {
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

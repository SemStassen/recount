import { useAtomSet } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { listProjectsQuery } from "#atoms/projects.ts";
import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomValue } from "#atoms/workspace-scope.tsx";

import { timeEntryPanelAtom } from "../time-entry-editor/time-entry-panel.tsx";
import { CalendarEntryCard } from "./calendar-entry-card.tsx";
import { layoutCalendarIntervals } from "./calendar-interval-layout.ts";
import { getVisibleDayEntries } from "./visible-day-entries.ts";

interface CalendarTimeEntriesProps {
  readonly day: DateTime.Zoned;
}

/** Completed entries fill their column's body. */
export function CalendarTimeEntries({ day }: CalendarTimeEntriesProps) {
  const setPanel = useAtomSet(timeEntryPanelAtom);

  const timeEntries = useWorkspaceAtomValue(listTimeEntriesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const dayEntries = getVisibleDayEntries(timeEntries, day);
  const layouts = layoutCalendarIntervals(dayEntries, day);

  return (
    <div {...stylex.props(styles.root)}>
      {dayEntries.map((entry) => {
        const layout = layouts.get(entry.id);

        if (!layout) {
          return null;
        }

        const project =
          entry.projectId === null
            ? null
            : (projectsById.get(entry.projectId) ?? null);

        return (
          <CalendarEntryCard
            key={entry.id}
            variant="recorded"
            zone={day.zone}
            entry={{
              startedAt: entry.startedAt,
              stoppedAt: entry.stoppedAt,
              project,
            }}
            onClick={() => {
              setPanel({ kind: "update", timeEntry: entry });
            }}
            layout={layout}
          />
        );
      })}
    </div>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    position: "relative",
    minWidth: 0,
  },
});

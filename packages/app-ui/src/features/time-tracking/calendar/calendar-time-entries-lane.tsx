import { useAtomSet, useAtomValue } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listProjectsQuery } from "#atoms/projects.ts";
import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { timeEntryPanelAtom } from "../time-entry-editor/time-entry-panel.tsx";
import { CalendarEntry } from "./calendar-entry.tsx";
import { calendarScaleAtom } from "./calendar-state.ts";

interface CalendarTimeEntriesLaneProps {
  readonly day: DateTime.Zoned;
}

/** Completed entries fill their column's body. */
export function CalendarTimeEntriesLane({ day }: CalendarTimeEntriesLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));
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

  const layoutPiecesByEntryId = scale.layout(timeEntries);

  const dayEntries = timeEntries
    .filter((entry) => layoutPiecesByEntryId.has(entry.id))
    .toSorted(
      (a, b) => a.startedAt.epochMilliseconds - b.startedAt.epochMilliseconds
    );

  return (
    <div {...stylex.props(styles.root)}>
      {dayEntries.map((entry) => {
        const layoutPieces = layoutPiecesByEntryId.get(entry.id);

        if (!layoutPieces) {
          return null;
        }

        const project =
          entry.projectId === null
            ? null
            : (projectsById.get(entry.projectId) ?? null);

        return (
          <CalendarEntry
            key={entry.id}
            variant="recorded"
            zone={day.zone}
            entry={{
              startedAt: entry.startedAt,
              stoppedAt: entry.stoppedAt,
              project,
            }}
            onClick={() => {
              setPanel({
                kind: "update",
                timeEntry: entry,
                zone: day.zone,
              });
            }}
            layoutPieces={layoutPieces}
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

import { useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { ProjectId } from "@recount/kernel";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";

import { projectsByIdAtom } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import type { TimeEntryPreview } from "../time-entry-editor/time-entry-editor-state.ts";
import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { CalendarEntry } from "./calendar-entry.tsx";
import { CalendarResizeHandles } from "./calendar-resize-handles.tsx";
import { calendarScaleAtom } from "./calendar-state.ts";

interface CalendarTimeEntriesLaneProps {
  readonly day: DateTime.Zoned;
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
  readonly preview: TimeEntryPreview | null;
  readonly onEdit: TimeEntryEditor["handleEdit"];
}

/** Recorded entries and the editable preview share one collision layout. */
export function CalendarTimeEntriesLane({
  day,
  timeEntries,
  preview,
  onEdit,
}: CalendarTimeEntriesLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));
  const projectsById = useWorkspaceAtomSuspense(projectsByIdAtom);

  const entries = preview
    ? [...timeEntries.filter((entry) => entry.id !== preview.id), preview]
    : timeEntries;

  const layoutPiecesByEntryId = scale.layout(entries);

  return (
    <div
      data-calendar-day={day.epochMilliseconds}
      {...stylex.props(styles.root)}
    >
      {entries
        .toSorted(
          (a, b) =>
            a.startedAt.epochMilliseconds - b.startedAt.epochMilliseconds
        )
        .map((entry) => {
          const layoutPieces = layoutPiecesByEntryId.get(entry.id);

          if (!layoutPieces) {
            return null;
          }

          const isPreview = entry.id === preview?.id;

          const project =
            entry.projectId === null
              ? null
              : (projectsById.get(ProjectId.make(entry.projectId)) ?? null);

          const openEditor = () => {
            const source = timeEntries.find(
              (candidate) => candidate.id === entry.id
            );

            if (source) {
              onEdit(source, day.zone);
            }
          };

          return (
            <div key={entry.id}>
              <CalendarEntry
                entryId={entry.id}
                variant={isPreview ? "preview" : "recorded"}
                zone={day.zone}
                entry={{
                  startedAt: entry.startedAt,
                  stoppedAt: entry.stoppedAt,
                  project,
                }}
                onClick={isPreview ? undefined : openEditor}
                layoutPieces={layoutPieces}
              />
              <CalendarResizeHandles
                id={entry.id}
                interval={entry}
                layoutPieces={layoutPieces}
                onClick={isPreview ? undefined : openEditor}
              />
            </div>
          );
        })}
    </div>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    cursor: "default",
    position: "relative",
    userSelect: "none",
    minWidth: 0,
  },
});

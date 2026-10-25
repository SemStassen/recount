import { useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { Fragment } from "react";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import type { TimeEntryPreview } from "../time-entry-interval.ts";
import { CalendarEntry } from "./calendar-entry.tsx";
import { CalendarResizeHandles } from "./calendar-resize-handles.tsx";
import { calendarScaleAtom } from "./calendar-state.ts";
import { calendarDayProps } from "./interaction/calendar-dom.ts";

interface CalendarTimeEntriesLaneProps {
  readonly day: DateTime.Zoned;
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
  readonly previews: ReadonlyArray<TimeEntryPreview>;
  readonly editor: TimeEntryEditor;
}

type LaneEntry =
  | { readonly kind: "recorded"; readonly entry: CompletedTimeEntry }
  | { readonly kind: "preview"; readonly entry: TimeEntryPreview };

/** Recorded entries and editable previews share one collision layout; a preview replaces its saved card. */
export function CalendarTimeEntriesLane({
  day,
  timeEntries,
  previews,
  editor,
}: CalendarTimeEntriesLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));

  const projects = useWorkspaceAtomSuspense(listProjectsQuery);

  // Keyed by plain string: draft previews carry the form's unbranded Project ID.
  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const previewIds = new Set(previews.map((preview) => preview.id));

  const laneEntries: ReadonlyArray<LaneEntry> = [
    ...timeEntries
      .filter((entry) => !previewIds.has(entry.id))
      .map((entry) => ({ kind: "recorded" as const, entry })),
    ...previews.map((entry) => ({ kind: "preview" as const, entry })),
  ];

  const layoutPiecesByEntryId = scale.layout(
    laneEntries.map(({ entry }) => entry)
  );

  const recordedInOrder = timeEntries.toSorted(
    (a, b) => a.startedAt.epochMilliseconds - b.startedAt.epochMilliseconds
  );

  return (
    <div {...calendarDayProps(day)} {...stylex.props(styles.root)}>
      {laneEntries
        .toSorted(
          (a, b) =>
            a.entry.startedAt.epochMilliseconds -
            b.entry.startedAt.epochMilliseconds
        )
        .map((laneEntry) => {
          const { entry } = laneEntry;
          const layoutPieces = layoutPiecesByEntryId.get(entry.id);

          if (!layoutPieces) {
            return null;
          }

          const project =
            entry.projectId === null
              ? null
              : (projectsById.get(entry.projectId) ?? null);

          const openEditor =
            laneEntry.kind === "recorded"
              ? () => {
                  editor.handleEdit(laneEntry.entry, day.zone);
                }
              : undefined;

          const recorded =
            laneEntry.kind === "recorded" ? laneEntry.entry : null;

          return (
            <Fragment key={entry.id}>
              <CalendarEntry
                entryId={entry.id}
                variant={laneEntry.kind}
                zone={day.zone}
                entry={{
                  startedAt: entry.startedAt,
                  stoppedAt: entry.stoppedAt,
                  project,
                }}
                onClick={openEditor}
                layoutPieces={layoutPieces}
                keyShortcuts={recorded ? "Enter E S M" : undefined}
                onKeyDown={(event) => {
                  if (!recorded || event.repeat) {
                    return;
                  }

                  if (event.key === "e") {
                    event.preventDefault();
                    editor.handleEdit(recorded, day.zone);
                  }

                  if (event.key === "s") {
                    event.preventDefault();
                    void editor.handleSplit(recorded, day.zone);
                  }

                  const next =
                    recordedInOrder[recordedInOrder.indexOf(recorded) + 1];

                  if (event.key === "m" && next) {
                    event.preventDefault();
                    void editor.handleMerge(recorded, next);
                  }
                }}
              />
              <CalendarResizeHandles
                id={entry.id}
                interval={entry}
                layoutPieces={layoutPieces}
                onClick={openEditor}
              />
            </Fragment>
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

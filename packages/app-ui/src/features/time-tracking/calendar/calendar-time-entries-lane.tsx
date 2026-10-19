import { useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Fragment } from "react";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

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
  readonly onEdit: TimeEntryEditor["handleEdit"];
}

type LaneEntry =
  | { readonly kind: "recorded"; readonly entry: CompletedTimeEntry }
  | { readonly kind: "preview"; readonly entry: TimeEntryPreview };

/** Recorded entries and editable previews share one collision layout; a preview replaces its saved card. */
export function CalendarTimeEntriesLane({
  day,
  timeEntries,
  previews,
  onEdit,
}: CalendarTimeEntriesLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));

  // Projects only label entries, so a pending or failed catalog leaves them unlabeled.
  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  // Keyed by plain string: draft previews carry the form's unbranded Project ID.
  const projectsById = new Map(
    projects.map((project) => [String(project.id), project])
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
                  onEdit(laneEntry.entry, day.zone);
                }
              : undefined;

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

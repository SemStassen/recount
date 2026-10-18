import { useAtomSet, useAtomValue } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";

import { projectsByIdAtom } from "#atoms/projects.ts";
import {
  useWorkspaceAtomSuspense,
  useWorkspaceId,
} from "#hooks/workspace-atoms.ts";

import { timeEntryEditorActionAtom } from "../time-entry-editor/time-entry-editor-state.ts";
import { CalendarEntry } from "./calendar-entry.tsx";
import { calendarInteractionAtoms } from "./calendar-interaction-atoms.ts";
import { CalendarResizeHandles } from "./calendar-resize-handles.tsx";
import { calendarScaleAtom } from "./calendar-state.ts";

interface CalendarTimeEntriesLaneProps {
  readonly day: DateTime.Zoned;
}

/** Completed entries fill their column's body. */
export function CalendarTimeEntriesLane({ day }: CalendarTimeEntriesLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));
  const setPanel = useAtomSet(timeEntryEditorActionAtom);

  const { timeEntries, draft, isBusy } = useAtomValue(
    calendarInteractionAtoms(useWorkspaceId()).view
  );

  const projectsById = useWorkspaceAtomSuspense(projectsByIdAtom);

  const layoutPiecesByEntryId = scale.layout(timeEntries);

  const dayEntries = timeEntries
    .filter((entry) => layoutPiecesByEntryId.has(entry.id))
    .toSorted(
      (a, b) => a.startedAt.epochMilliseconds - b.startedAt.epochMilliseconds
    );

  const previewPieces = draft
    ? scale
        .layout([
          ...timeEntries.filter((entry) => entry.id !== draft.id),
          {
            id: draft.id,
            startedAt: draft.startedAt,
            stoppedAt: draft.stoppedAt,
          },
        ])
        .get(draft.id)
    : undefined;

  const previewProject = draft?.source?.projectId
    ? (projectsById.get(draft.source.projectId) ?? null)
    : null;

  return (
    <div
      data-calendar-day={day.epochMilliseconds}
      {...stylex.props(styles.root)}
    >
      {dayEntries.map((entry) => {
        const layoutPieces = layoutPiecesByEntryId.get(entry.id);

        if (
          !layoutPieces ||
          (draft?.phase === "editing" && draft.id === entry.id)
        ) {
          return null;
        }

        const project =
          entry.projectId === null
            ? null
            : (projectsById.get(entry.projectId) ?? null);

        const openEditor = () => {
          setPanel({
            type: "open",
            panel: { kind: "update", timeEntry: entry, zone: day.zone },
          });
        };

        return (
          <div key={entry.id}>
            <CalendarEntry
              entryId={entry.id}
              variant="recorded"
              disabled={isBusy}
              isDragSource={draft?.id === entry.id}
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
              disabled={isBusy}
              onClick={openEditor}
            />
          </div>
        );
      })}
      {draft && previewPieces && (
        <>
          <CalendarEntry
            entryId={
              ["selected", "editing"].includes(draft.phase)
                ? draft.id
                : undefined
            }
            disabled={isBusy}
            variant="preview"
            zone={day.zone}
            entry={{
              startedAt: draft.startedAt,
              stoppedAt: draft.stoppedAt,
              project: previewProject,
            }}
            layoutPieces={previewPieces}
          />
          {["selected", "editing"].includes(draft.phase) && (
            <CalendarResizeHandles
              id={draft.id}
              interval={draft}
              layoutPieces={previewPieces}
              disabled={isBusy}
            />
          )}
        </>
      )}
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

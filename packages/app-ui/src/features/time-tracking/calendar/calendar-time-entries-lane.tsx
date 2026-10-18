import { useAtomSet, useAtomValue } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { timeEntryEditorActionAtom } from "../time-entry-editor/time-entry-editor-state.ts";
import { CalendarEntry } from "./calendar-entry.tsx";
import { CalendarResizeHandles } from "./calendar-resize-handles.tsx";
import { calendarScaleAtom } from "./calendar-state.ts";
import type { CalendarInteraction } from "./use-calendar-interaction.ts";

interface CalendarTimeEntriesLaneProps {
  readonly day: DateTime.Zoned;
  readonly interaction: CalendarInteraction;
}

/** Completed entries fill their column's body. */
export function CalendarTimeEntriesLane({
  day,
  interaction,
}: CalendarTimeEntriesLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));
  const setPanel = useAtomSet(timeEntryEditorActionAtom);

  const { timeEntries } = interaction;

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

  const { draft } = interaction;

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
              disabled={interaction.isBusy}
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
              disabled={interaction.isBusy}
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
            disabled={interaction.isBusy}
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
              disabled={interaction.isBusy}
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

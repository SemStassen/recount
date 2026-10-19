import { useAtomValue } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { CalendarEntry } from "../calendar/calendar-entry.tsx";
import {
  calendarSelectionAtom,
  calendarScaleAtom,
} from "../calendar/calendar-state.ts";
import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { workSuggestionsAtom } from "./work-suggestions-state.ts";

export function WorkSuggestionsLane({
  onCreate,
}: {
  readonly onCreate: TimeEntryEditor["handleCreateFrom"];
}) {
  const { focusedDay: day } = useAtomValue(calendarSelectionAtom);
  const { generation, suggestions } = useAtomValue(workSuggestionsAtom);

  const isPending =
    generation.kind === "generating" || generation.kind === "cancelling";

  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const projectsById = new Map(
    projects.map((project) => [String(project.id), project])
  );

  const scale = useAtomValue(calendarScaleAtom(day));

  const entries = suggestions.map((suggestion) => ({
    id: suggestion.id,
    suggestion,
    startedAt: DateTime.makeUnsafe(suggestion.start),
    stoppedAt: DateTime.makeUnsafe(suggestion.end),
    project:
      suggestion.projectId === null
        ? null
        : (projectsById.get(suggestion.projectId) ?? null),
  }));

  const layoutPiecesByEntryId = scale.layout(entries);

  return (
    <div {...stylex.props(styles.root)}>
      <div className="ph-no-capture" aria-label="Suggested time entries">
        {entries.map((entry) => {
          const layoutPieces = layoutPiecesByEntryId.get(entry.id);

          if (!layoutPieces) {
            return null;
          }

          return (
            <CalendarEntry
              key={entry.id}
              variant="suggested"
              entry={entry}
              layoutPieces={layoutPieces}
              zone={day.zone}
              disabled={isPending}
              onClick={() => {
                onCreate(day.zone, {
                  startedAt: entry.suggestion.start,
                  stoppedAt: entry.suggestion.end,
                  projectId: entry.suggestion.projectId,
                  activityId: entry.suggestion.activityId,
                });
              }}
            />
          );
        })}
      </div>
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

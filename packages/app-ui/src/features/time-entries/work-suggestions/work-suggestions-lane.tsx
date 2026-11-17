import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { HexColor } from "@recount/kernel";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";
import { use, useEffect } from "react";

import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { CalendarEntry } from "../calendar/calendar-entry.tsx";
import { calendarScaleAtom } from "../calendar/calendar-state.ts";
import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useWorkSuggestionReview } from "./use-work-suggestion-review.ts";
import { useWorkSuggestionDay } from "./use-work-suggestions.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

interface WorkSuggestionsLaneProps {
  readonly editor: TimeEntryEditor;
}

const deletedProject = {
  name: "Deleted project",
  color: HexColor.make("#ff0000"),
};

const styles = stylex.create({
  root: {
    flex: 1,
    position: "relative",
    minWidth: 0,
  },
});

/** Shows only pending suggestions. An accepted suggestion is a Time Entry now, and a dismissed suggestion is done. */
export function WorkSuggestionsLane({ editor }: WorkSuggestionsLaneProps) {
  const review = useWorkSuggestionReview(editor);
  const { host, dayRange, focusedDay, dayResult } = useWorkSuggestionDay();
  const registry = use(RegistryContext);
  const { zone } = focusedDay;
  const day = AsyncResult.getOrElse(dayResult, () => null);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const scale = useAtomValue(calendarScaleAtom(focusedDay));

  const pending =
    day?.suggestions.filter(({ status }) => status.kind === "pending") ?? [];

  // Background runs store days on their own. The shown day reads again after each of them. The day
  // range is a new object on each render, so the effect depends on its values.
  const { workspaceId } = dayRange;
  const dayStart = dayRange.period.start.epochMilliseconds;
  const dayEnd = dayRange.period.end.epochMilliseconds;

  useEffect(
    () =>
      host.onDayChanged(() => {
        registry.refresh(
          workSuggestionDayAtom(host, {
            workspaceId,
            period: {
              start: DateTime.makeUnsafe(dayStart),
              end: DateTime.makeUnsafe(dayEnd),
            },
          })
        );
      }),
    [host, registry, workspaceId, dayStart, dayEnd]
  );

  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const entries = pending.map((suggestion) => ({
    id: suggestion.id,
    suggestion,
    period: suggestion.period,
    project:
      suggestion.projectId === null
        ? null
        : (projectsById.get(suggestion.projectId) ?? deletedProject),
  }));

  const layoutPiecesByEntryId = scale.layout(entries);

  return (
    <div {...stylex.props(styles.root)}>
      <div className="ph-no-capture" aria-label="Suggested time entries">
        {day !== null &&
          entries.map((entry) => {
            const layoutPieces = layoutPiecesByEntryId.get(entry.id);
            const { suggestion } = entry;

            if (!layoutPieces) {
              return null;
            }

            return (
              <CalendarEntry
                key={entry.id}
                variant="suggested"
                entry={entry}
                layoutPieces={layoutPieces}
                zone={zone}
                onClick={() => {
                  review.edit(day, suggestion, zone);
                }}
              />
            );
          })}
      </div>
    </div>
  );
}

import { useAtomSet } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { CalendarEntryCard } from "../calendar/calendar-entry-card.tsx";
import { layoutCalendarIntervals } from "../calendar/calendar-interval-layout.ts";
import { timeEntryPanelAtom } from "../time-entry-editor/time-entry-panel.tsx";
import { useWorkSuggestions } from "./use-work-suggestions.ts";

export function WorkSuggestionsLane() {
  const setPanel = useAtomSet(timeEntryPanelAtom);

  const { supported, day, result, projectsById, isGenerating } =
    useWorkSuggestions();

  if (!supported) {
    return null;
  }

  const layouts = layoutCalendarIntervals(
    result?.suggestions.map((suggestion) => ({
      id: suggestion.id,
      startedAt: DateTime.makeUnsafe(suggestion.start),
      stoppedAt: DateTime.makeUnsafe(suggestion.end),
    })) ?? [],
    day
  );

  return (
    <div {...stylex.props(styles.root)}>
      <div className="ph-no-capture" aria-label="Suggested time entries">
        {result?.suggestions.map((suggestion) => {
          const layout = layouts.get(suggestion.id);

          if (!layout) {
            return null;
          }

          const project =
            suggestion.projectId === null
              ? null
              : (projectsById.get(suggestion.projectId) ?? null);

          return (
            <CalendarEntryCard
              key={suggestion.id}
              variant="suggested"
              entry={{
                startedAt: DateTime.makeUnsafe(suggestion.start),
                stoppedAt: DateTime.makeUnsafe(suggestion.end),
                project,
              }}
              layout={layout}
              zone={day.zone}
              disabled={isGenerating}
              onClick={() => {
                setPanel({
                  kind: "suggestion",
                  suggestion,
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

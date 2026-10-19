import { useAtomValue } from "@effect/atom-react";
import * as stylex from "@stylexjs/stylex";
import { AsyncResult } from "effect/reactivity";

import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";

import { WorkSuggestionsControls } from "../work-suggestions/work-suggestions-controls.tsx";
import { WorkSuggestionsLane } from "../work-suggestions/work-suggestions-lane.tsx";
import { CalendarDayHeader } from "./calendar-day-header.tsx";
import { CalendarHeaderCell } from "./calendar-header-cell.tsx";
import { CalendarHeaderRow } from "./calendar-header-row.tsx";
import { CalendarLane } from "./calendar-lane.tsx";
import { $calendarLayout } from "./calendar-layout.stylex.ts";
import { CalendarNowIndicator } from "./calendar-now-indicator.tsx";
import { calendarSelectionAtom } from "./calendar-state.ts";
import { CalendarTimeEntriesLane } from "./calendar-time-entries-lane.tsx";
import { CalendarTimeGrid } from "./calendar-time-grid.tsx";
import { useCalendarInteraction } from "./interaction/use-calendar-interaction.ts";
import type { CalendarEditor } from "./interaction/use-calendar-interaction.ts";
import { getCalendarLanes } from "./layout/calendar-lanes.ts";

interface CalendarTimelineProps {
  readonly editor: CalendarEditor;
}

/** Owns lane order, matching headers and bodies, and their shared grid tracks. */
export function CalendarTimeline({ editor }: CalendarTimelineProps) {
  const { focusedDay, view } = useAtomValue(calendarSelectionAtom);

  // A failed or pending list renders an empty calendar instead of suspending the page.
  const timeEntries = useWorkspaceAtomValue(listTimeEntriesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const interaction = useCalendarInteraction({ timeEntries, editor });

  const hasWorkSuggestions = useAppHost().workSuggestions.kind === "supported";

  const lanes = getCalendarLanes(focusedDay, view, hasWorkSuggestions).map(
    ({ kind, day }) => {
      const key = `${kind}:${day.epochMilliseconds}`;
      const isRecorded = kind === "recorded";

      return {
        track: isRecorded
          ? "minmax(0, 1fr)"
          : `minmax(0, min(360px, calc((100% - ${$calendarLayout.timeAxisWidth}) / 2)))`,
        header: (
          <CalendarHeaderCell key={key}>
            {isRecorded ? (
              <CalendarDayHeader day={day} />
            ) : (
              <WorkSuggestionsControls />
            )}
          </CalendarHeaderCell>
        ),
        body: (
          <CalendarLane key={key} day={day}>
            {isRecorded ? (
              <CalendarTimeEntriesLane
                day={day}
                timeEntries={timeEntries}
                previews={interaction.previews}
                onEdit={editor.handleEdit}
              />
            ) : (
              <WorkSuggestionsLane onCreate={editor.handleCreateFrom} />
            )}
            <CalendarNowIndicator day={day} />
          </CalendarLane>
        ),
      };
    }
  );

  return (
    <section
      {...interaction.rootProps}
      {...stylex.props(
        styles.root,
        styles.columns(lanes.map((lane) => lane.track).join(" "))
      )}
    >
      <CalendarHeaderRow>{lanes.map((lane) => lane.header)}</CalendarHeaderRow>
      <CalendarTimeGrid>{lanes.map((lane) => lane.body)}</CalendarTimeGrid>
    </section>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr)",
    position: "relative",
    minHeight: 0,
    minWidth: 0,
  },
  columns: (tracks: string) => ({
    gridTemplateColumns: `${$calendarLayout.timeAxisWidth} ${tracks}`,
  }),
});

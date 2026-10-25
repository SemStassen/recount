import { useAtomValue } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import * as stylex from "@stylexjs/stylex";

import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useAppHost } from "#host/app-host.tsx";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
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
import { calendarRootProps } from "./interaction/calendar-dom.ts";
import { useCalendarInteraction } from "./interaction/use-calendar-interaction.ts";
import { getCalendarLanes } from "./layout/calendar-lanes.ts";

interface CalendarTimelineProps {
  readonly editor: TimeEntryEditor;
  readonly timeEntries: ReadonlyArray<CompletedTimeEntry>;
}

/** Owns lane order, matching headers and bodies, and their shared grid tracks. */
export function CalendarTimeline({
  editor,
  timeEntries,
}: CalendarTimelineProps) {
  const { focusedDay, view } = useAtomValue(calendarSelectionAtom);

  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const interaction = useCalendarInteraction({
    timeEntries,
    editor,
    weekStartsOn,
  });

  const hasWorkSuggestions = useAppHost().workSuggestions.kind === "supported";

  const lanes = getCalendarLanes(
    focusedDay,
    view,
    weekStartsOn,
    hasWorkSuggestions
  ).map(({ kind, day }) => {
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
            <WorkSuggestionsControls
              editor={editor}
              timeEntries={timeEntries}
            />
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
              editor={editor}
            />
          ) : (
            <WorkSuggestionsLane editor={editor} timeEntries={timeEntries} />
          )}
          <CalendarNowIndicator day={day} />
        </CalendarLane>
      ),
    };
  });

  return (
    <section
      {...interaction.rootProps}
      {...calendarRootProps}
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

import { useAtomValue } from "@effect/atom-react";
import type { TimeEntry } from "@recount/domain/time-entry";
import * as stylex from "@stylexjs/stylex";
import { Suspense } from "react";

import { calendarDayCountAtom } from "#atoms/device-settings.ts";
import { getUserPreferencesQuery } from "#atoms/user-preferences.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { useAppHost } from "#host/app-host.tsx";

import { calendarSelectionAtom } from "../calendar-state.ts";
import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { WorkSuggestionsControls } from "../work-suggestions/work-suggestions-controls.tsx";
import { WorkSuggestionsLane } from "../work-suggestions/work-suggestions-lane.tsx";
import { CalendarDayHeader } from "./calendar-day-header.tsx";
import { CalendarHeaderCell } from "./calendar-header-cell.tsx";
import { CalendarHeaderRow } from "./calendar-header-row.tsx";
import { CalendarLane } from "./calendar-lane.tsx";
import { $calendarLayout } from "./calendar-layout.stylex.ts";
import { CalendarNowIndicator } from "./calendar-now-indicator.tsx";
import { CalendarTimeEntriesLane } from "./calendar-time-entries-lane.tsx";
import { CalendarTimeGrid } from "./calendar-time-grid.tsx";
import { useCalendarInteraction } from "./interaction/use-calendar-interaction.ts";
import { getCalendarLanes } from "./layout/get-calendar-lanes.ts";

interface CalendarTimelineProps {
  readonly editor: TimeEntryEditor;
  readonly timeEntries: ReadonlyArray<TimeEntry>;
}

const styles = stylex.create({
  root: {
    flex: "1",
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

export function CalendarTimeline({
  editor,
  timeEntries,
}: CalendarTimelineProps) {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const dayCount = useAtomValue(calendarDayCountAtom);

  const { weekStartsOn } = useQuerySuspense(getUserPreferencesQuery);

  const interaction = useCalendarInteraction({
    timeEntries,
    editor,
    weekStartsOn,
  });

  const hasWorkSuggestions = useAppHost().workSuggestions.kind === "supported";

  const lanes = getCalendarLanes(
    focusedDay,
    dayCount,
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
            // Accepting subtracts the logged time, so the suggestions wait for it and the calendar does not.
            <Suspense fallback={null}>
              <WorkSuggestionsControls editor={editor} />
            </Suspense>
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
            <Suspense fallback={null}>
              <WorkSuggestionsLane editor={editor} />
            </Suspense>
          )}
          <CalendarNowIndicator day={day} />
        </CalendarLane>
      ),
    };
  });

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

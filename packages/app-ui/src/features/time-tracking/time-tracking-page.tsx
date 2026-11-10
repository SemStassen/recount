import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import * as stylex from "@stylexjs/stylex";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import {
  AppPage,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { CalendarDatePicker } from "./calendar/calendar-date-picker.tsx";
import { CalendarNavigation } from "./calendar/calendar-navigation.tsx";
import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { CalendarTimeline } from "./calendar/calendar-timeline.tsx";
import { CalendarViewMenu } from "./calendar/calendar-view-menu.tsx";
import { TimeEntryPanel } from "./time-entry-editor/time-entry-panel.tsx";
import { useTimeEntryEditor } from "./time-entry-editor/use-time-entry-editor.ts";
import { useCalendarTimeEntriesQuery } from "./use-calendar-time-entries-query.ts";

const styles = stylex.create({
  content: {
    flex: 1,
    overflow: "hidden",
    display: "flex",
    minHeight: 0,
  },
});

export function TimeTrackingPage() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const editor = useTimeEntryEditor();

  const timeEntriesQuery = useCalendarTimeEntriesQuery();
  const timeEntriesResult = useWorkspaceAtomValue(timeEntriesQuery);

  // The New time entry default fills the gap after the day's last entry, so it waits for them.
  const timeEntries = AsyncResult.value(timeEntriesResult);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <CalendarDatePicker />
          <CalendarNavigation />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button
            size="sm"
            disabled={Option.isNone(timeEntries)}
            onClick={() => {
              if (Option.isSome(timeEntries)) {
                editor.handleCreate(focusedDay, timeEntries.value);
              }
            }}
          >
            <Icons.Plus />
            New time entry
          </Button>
          <CalendarViewMenu />
        </AppPageHeaderEnd>
      </AppPageHeader>
      <div {...stylex.props(styles.content)}>
        <QueryResult
          result={timeEntriesResult}
          failureTitle="Couldn't load time entries"
          pending={<CalendarTimeline editor={editor} timeEntries={[]} />}
        >
          {(loaded) => (
            <CalendarTimeline editor={editor} timeEntries={loaded} />
          )}
        </QueryResult>
        <TimeEntryPanel editor={editor} />
      </div>
    </AppPage>
  );
}

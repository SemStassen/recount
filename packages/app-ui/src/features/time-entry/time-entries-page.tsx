import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import { useWorkspaceQueryValue } from "#atoms/use-workspace-query.ts";
import {
  AppPage,
  AppPageBody,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderRow,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";

import { calendarSelectionAtom } from "./calendar-state.ts";
import { calendarTimeEntriesQuery } from "./calendar-time-entries-query.ts";
import { CalendarDatePicker } from "./calendar/calendar-date-picker.tsx";
import { CalendarNavigation } from "./calendar/calendar-navigation.tsx";
import { CalendarTimeline } from "./calendar/calendar-timeline.tsx";
import { CalendarViewMenu } from "./calendar/calendar-view-menu.tsx";
import { TimeEntryPanel } from "./time-entry-editor/time-entry-panel.tsx";
import { useTimeEntryEditor } from "./time-entry-editor/use-time-entry-editor.ts";

export function TimeEntriesPage() {
  const workspaceId = useWorkspaceId();
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const editor = useTimeEntryEditor();

  const timeEntriesResult = useWorkspaceQueryValue(calendarTimeEntriesQuery);

  // The New time entry default fills the gap after the day's last entry, so it waits for them.
  const timeEntries = AsyncResult.value(timeEntriesResult);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderRow>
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
        </AppPageHeaderRow>
      </AppPageHeader>
      <AppPageBody>
        <QueryResult
          query={calendarTimeEntriesQuery(workspaceId)}
          failureTitle="Couldn't load time entries"
          pending={<CalendarTimeline editor={editor} timeEntries={[]} />}
        >
          {(loaded) => (
            <CalendarTimeline editor={editor} timeEntries={loaded} />
          )}
        </QueryResult>
        <TimeEntryPanel editor={editor} />
      </AppPageBody>
    </AppPage>
  );
}

import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $fontSize, $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";

import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import {
  AppPage,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";

import { CalendarNavigation } from "./calendar/calendar-navigation.tsx";
import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { CalendarTimeline } from "./calendar/calendar-timeline.tsx";
import { CalendarViewMenu } from "./calendar/calendar-view-menu.tsx";
import { TimeEntryPanel } from "./time-entry-editor/time-entry-panel.tsx";
import { useTimeEntryEditor } from "./time-entry-editor/use-time-entry-editor.ts";

export function TimeTrackingPage() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const editor = useTimeEntryEditor();

  // The New time entry default fills the gap after the day's last entry.
  const timeEntries = useWorkspaceAtomValue(listTimeEntriesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <h1 {...stylex.props(styles.title)}>
            {DateTime.format(focusedDay, {
              month: "short",
              year: "2-digit",
            })}
          </h1>
          <CalendarNavigation />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button
            onClick={() => {
              editor.handleCreate(focusedDay, timeEntries);
            }}
          >
            <Icons.Plus />
            New time entry
          </Button>
          <CalendarViewMenu />
        </AppPageHeaderEnd>
      </AppPageHeader>
      <div {...stylex.props(styles.content)}>
        <CalendarTimeline editor={editor} />
        <TimeEntryPanel
          form={editor.form}
          selection={editor.selection}
          onClose={editor.handleClose}
          onDelete={editor.handleDelete}
        />
      </div>
    </AppPage>
  );
}

const styles = stylex.create({
  title: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  content: {
    flex: 1,
    overflow: "hidden",
    display: "flex",
    minHeight: 0,
  },
});

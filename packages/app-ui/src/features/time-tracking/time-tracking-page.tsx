import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $fontSize, $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { useEffect } from "react";

import {
  AppPage,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";

import { CalendarNavigation } from "./calendar/calendar-navigation.tsx";
import { calendarSelectionAtom } from "./calendar/calendar-state.ts";
import { CalendarTimeline } from "./calendar/calendar-timeline.tsx";
import { CalendarViewMenu } from "./calendar/calendar-view-menu.tsx";
import { timeEntryPanelAtom } from "./time-entry-editor/time-entry-panel-state.ts";
import { TimeEntryPanel } from "./time-entry-editor/time-entry-panel.tsx";
import { useTimeEntryWritePending } from "./time-entry-editor/use-time-entry-write-pending.ts";

export function TimeTrackingPage() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const isWritePending = useTimeEntryWritePending();
  const setPanel = useAtomSet(timeEntryPanelAtom);

  // The page is remounted for Workspace changes; registry atoms outlive that mount.
  useEffect(
    () => () => {
      setPanel({ kind: "closed" });
    },
    [setPanel]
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
            disabled={isWritePending}
            onClick={() => {
              setPanel({
                kind: "create",
                day: focusedDay,
              });
            }}
          >
            <Icons.Plus />
            New time entry
          </Button>
          <CalendarViewMenu />
        </AppPageHeaderEnd>
      </AppPageHeader>
      <div {...stylex.props(styles.content)}>
        <CalendarTimeline />
        <TimeEntryPanel />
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

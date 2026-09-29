import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";
import { DateTime } from "effect";

import {
  AppPage,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { CalendarNavigation } from "#features/calendar/calendar-navigation.tsx";
import { selectedCalendarDayZonedAtom } from "#features/calendar/calendar-state.ts";
import { DayView } from "#features/calendar/day-view.tsx";

import {
  TimeEntryPanel,
  timeEntryPanelAtom,
} from "./-components/time-entry-panel.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/")({
  component: RouteComponent,
});

function RouteComponent() {
  const setTimeEntryPanel = useAtomSet(timeEntryPanelAtom);
  const selectedDayZoned = useAtomValue(selectedCalendarDayZonedAtom);

  const handleTimeEntryPanelOpen = () => {
    setTimeEntryPanel({ mode: "create" });
  };

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <h1 {...stylex.props(styles.title)}>
            {DateTime.format(selectedDayZoned, {
              month: "short",
              year: "2-digit",
            })}
          </h1>
          <CalendarNavigation />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button onClick={handleTimeEntryPanelOpen}>
            <Icons.Plus />
            New time entry
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <div {...stylex.props(styles.content)}>
        <DayView />
        <TimeEntryPanel />
      </div>
    </AppPage>
  );
}

const styles = stylex.create({
  title: {
    marginBlock: 0,
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  content: {
    flex: 1,
    overflow: "hidden",
    display: "flex",
    flexDirection: "row",
    minHeight: 0,
  },
});

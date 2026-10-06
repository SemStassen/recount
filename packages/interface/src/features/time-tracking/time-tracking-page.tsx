import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { fontSizeVars, fontWeightVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import {
  AppPage,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useAppPlatform } from "#platform/app-platform.tsx";

import { CalendarColumnBody } from "./calendar/calendar-column-body.tsx";
import { CalendarColumnHeader } from "./calendar/calendar-column-header.tsx";
import { CalendarContent } from "./calendar/calendar-content.tsx";
import { CalendarDayHeader } from "./calendar/calendar-day-header.tsx";
import { CalendarHeader } from "./calendar/calendar-header.tsx";
import { CalendarNavigation } from "./calendar/calendar-navigation.tsx";
import { CalendarNowIndicator } from "./calendar/calendar-now-indicator.tsx";
import { selectedCalendarDayZonedAtom } from "./calendar/calendar-state.ts";
import { CalendarTimeEntries } from "./calendar/calendar-time-entries.tsx";
import { CalendarTimeline } from "./calendar/calendar-timeline.tsx";
import {
  TimeEntryPanel,
  timeEntryPanelAtom,
} from "./time-entry-editor/time-entry-panel.tsx";
import { WorkSuggestionsControls } from "./work-suggestions/work-suggestions-controls.tsx";
import { WorkSuggestionsLane } from "./work-suggestions/work-suggestions-lane.tsx";

export function TimeTrackingPage() {
  const day = useAtomValue(selectedCalendarDayZonedAtom);
  const setPanel = useAtomSet(timeEntryPanelAtom);

  const hasWorkSuggestions =
    useAppPlatform().workSuggestions.kind === "supported";

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <h1 {...stylex.props(styles.title)}>
            {DateTime.format(day, {
              month: "short",
              year: "2-digit",
            })}
          </h1>
          <CalendarNavigation />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button
            onClick={() => {
              setPanel({ kind: "create" });
            }}
          >
            <Icons.Plus />
            New time entry
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <div {...stylex.props(styles.content)}>
        <CalendarTimeline
          columns={
            hasWorkSuggestions
              ? "minmax(0, 1fr) minmax(0, min(360px, calc((100% - 72px) / 2)))"
              : "minmax(0, 1fr)"
          }
        >
          <CalendarHeader>
            <CalendarColumnHeader>
              <CalendarDayHeader day={day} />
            </CalendarColumnHeader>
            {hasWorkSuggestions && (
              <CalendarColumnHeader>
                <WorkSuggestionsControls />
              </CalendarColumnHeader>
            )}
          </CalendarHeader>
          <CalendarContent>
            <CalendarColumnBody>
              <CalendarTimeEntries day={day} />
              <CalendarNowIndicator day={day} />
            </CalendarColumnBody>
            {hasWorkSuggestions && (
              <CalendarColumnBody>
                <WorkSuggestionsLane />
              </CalendarColumnBody>
            )}
          </CalendarContent>
        </CalendarTimeline>
        <TimeEntryPanel day={day} />
      </div>
    </AppPage>
  );
}

const styles = stylex.create({
  title: {
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  content: {
    flex: 1,
    overflow: "hidden",
    display: "flex",
    minHeight: 0,
  },
});

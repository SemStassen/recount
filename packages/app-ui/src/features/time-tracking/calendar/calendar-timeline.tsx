import { useAtomValue } from "@effect/atom-react";
import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { useAppHost } from "#host/app-host.tsx";

import { WorkSuggestionsControls } from "../work-suggestions/work-suggestions-controls.tsx";
import { WorkSuggestionsLane } from "../work-suggestions/work-suggestions-lane.tsx";
import { CalendarDayHeader } from "./calendar-day-header.tsx";
import { CalendarHeaderCell } from "./calendar-header-cell.tsx";
import { CalendarHeaderRow } from "./calendar-header-row.tsx";
import { CalendarLane } from "./calendar-lane.tsx";
import { getCalendarLanes } from "./calendar-lanes.ts";
import { $calendarLayout } from "./calendar-layout.stylex.ts";
import { CalendarNowIndicator } from "./calendar-now-indicator.tsx";
import { calendarSelectionAtom } from "./calendar-state.ts";
import { CalendarTimeEntriesLane } from "./calendar-time-entries-lane.tsx";
import { CalendarTimeGrid } from "./calendar-time-grid.tsx";
import { useCalendarInteraction } from "./use-calendar-interaction.ts";

/** Owns lane order, matching headers and bodies, and their shared grid tracks. */
export function CalendarTimeline() {
  const { focusedDay, view } = useAtomValue(calendarSelectionAtom);
  const interaction = useCalendarInteraction();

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
              <CalendarTimeEntriesLane day={day} interaction={interaction} />
            ) : (
              <WorkSuggestionsLane />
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
      aria-busy={interaction.draft?.phase === "saving"}
      data-calendar-interaction={interaction.draft?.phase}
      {...stylex.props(
        styles.root,
        styles.columns(lanes.map((lane) => lane.track).join(" "))
      )}
    >
      <CalendarHeaderRow>{lanes.map((lane) => lane.header)}</CalendarHeaderRow>
      <CalendarTimeGrid>{lanes.map((lane) => lane.body)}</CalendarTimeGrid>
      {interaction.status && (
        <output aria-live="polite" {...stylex.props(styles.status)}>
          {interaction.status}
        </output>
      )}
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
  status: {
    padding: $spacing[2],
    borderRadius: $radius.md,
    backgroundColor: $color.popover,
    color: $color.foreground,
    fontSize: $fontSize.xs,
    pointerEvents: "none",
    position: "absolute",
    zIndex: 6,
    bottom: $spacing[2],
    left: $spacing[2],
    maxWidth: "calc(100% - 16px)",
  },
  columns: (tracks: string) => ({
    gridTemplateColumns: `${$calendarLayout.timeAxisWidth} ${tracks}`,
  }),
});

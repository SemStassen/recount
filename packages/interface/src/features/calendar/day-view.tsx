import { useAtomValue } from "@effect/atom-react";
import { colorVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { AsyncResult } from "effect/unstable/reactivity";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomValue } from "#atoms/workspace-scope.tsx";
import { isSameDayInZone } from "#lib/utils/date-time.ts";

import { CalendarEntryCard } from "./calendar-entry-card.tsx";
import { selectedCalendarDayZonedAtom } from "./calendar-state.ts";
import { DayHeader } from "./day-header.tsx";
import { layoutDayViewEntries } from "./day-view-entry-layout.ts";
import {
  DAY_VIEW_HOURS,
  DAY_VIEW_MIN_HOUR_HEIGHT,
  getDayViewMetrics,
  getMinuteOfDayInZone,
} from "./day-view-time.ts";
import { HourRail } from "./hour-rail.tsx";
import { NowLine } from "./now-line.tsx";
import { getVisibleDayEntries } from "./visible-day-entries.ts";

export function DayView() {
  const selectedDayZoned = useAtomValue(selectedCalendarDayZonedAtom);
  const nowUtcMinute = useAtomValue(nowUtcMinuteAtom);

  const timeEntries = useWorkspaceAtomValue(listTimeEntriesQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const projects = useWorkspaceAtomValue(listProjectsQuery).pipe(
    AsyncResult.getOrElse(() => [])
  );

  const dayEntries = getVisibleDayEntries(timeEntries, selectedDayZoned);

  const isToday = isSameDayInZone(
    nowUtcMinute,
    selectedDayZoned,
    selectedDayZoned.zone
  );

  const day = getDayViewMetrics(selectedDayZoned);
  const layouts = layoutDayViewEntries(dayEntries, selectedDayZoned);

  const hours = Array.from({ length: day.hours }, (_, hour) => hour);

  const nowPosition = `${(getMinuteOfDayInZone(nowUtcMinute, selectedDayZoned) / (DAY_VIEW_HOURS * 60)) * 100}%`;

  return (
    <section {...stylex.props(styles.root)}>
      <DayHeader day={selectedDayZoned} isToday={isToday} />
      <div {...stylex.props(styles.scrollArea)}>
        <div
          {...stylex.props(styles.timelineLayout)}
          style={{
            height: `max(100%, ${DAY_VIEW_HOURS * DAY_VIEW_MIN_HOUR_HEIGHT}px)`,
          }}
        >
          <HourRail hours={hours} />
          <div {...stylex.props(styles.dayColumn)}>
            {isToday && (
              <NowLine
                time={DateTime.setZone(nowUtcMinute, selectedDayZoned.zone)}
                top={nowPosition}
              />
            )}

            {dayEntries.map((entry) => {
              const layout = layouts.get(entry.id);

              if (!layout) {
                return null;
              }

              const project = projects.find(
                (item) => item.id === entry.projectId
              );

              return (
                <CalendarEntryCard
                  calendarZone={selectedDayZoned.zone}
                  entry={entry}
                  key={entry.id}
                  layout={layout}
                  project={project ?? null}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
  },
  scrollArea: {
    flex: 1,
    scrollBehavior: "smooth",
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehaviorY: "none",
  },
  timelineLayout: {
    display: "grid",
    gridTemplateColumns: "72px minmax(0, 1fr)",
    minHeight: 0,
  },
  dayColumn: {
    backgroundImage: `repeating-linear-gradient(to bottom, ${colorVars.border} 0px 1px, transparent 1px 4.166666667%)`,
    isolation: "isolate",
    position: "relative",
  },
});

import { useAtom, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Calendar } from "@recount/ui/calendar";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSubmenu,
  MenuSubmenuContent,
  MenuSubmenuTrigger,
  MenuTrigger,
} from "@recount/ui/menu";
import { StatusDot } from "@recount/ui/status-dot";
import { DateTime, Duration } from "effect";
import { useState } from "react";

import {
  developerClockOffsetMillisAtom,
  nowUtcMinuteAtom,
} from "#atoms/clock.ts";
import { calendarSelectionAtom } from "#features/time-tracking/calendar/calendar-state.ts";
import {
  getOffsetTransitions,
  startOfDayInZone,
  zonedDayBounds,
} from "#lib/utils/date-time.ts";

export function ClockMenu() {
  const [offsetMillis, setOffsetMillis] = useAtom(
    developerClockOffsetMillisAtom
  );

  const [{ focusedDay }, setSelection] = useAtom(calendarSelectionAtom);

  const [isOpen, setIsOpen] = useState(false);

  const isLive = offsetMillis === 0;

  const nowUtc = useAtomValue(nowUtcMinuteAtom);
  const appNow = DateTime.setZone(nowUtc, focusedDay.zone);

  const systemNowZoned = DateTime.setZone(
    DateTime.nowUnsafe(),
    focusedDay.zone
  );

  const nextForwardTransitionPreset = getNextOffsetTransitionPreset(
    systemNowZoned,
    "forward"
  );

  const nextBackwardTransitionPreset = getNextOffsetTransitionPreset(
    systemNowZoned,
    "backward"
  );

  const handleSetAppTime = (now: DateTime.Utc | null) => {
    const systemNow = DateTime.nowUnsafe();
    const selectedNow = now ?? systemNow;

    setOffsetMillis(
      selectedNow.epochMilliseconds - systemNow.epochMilliseconds
    );
    setSelection((current) => ({
      ...current,
      focusedDay: startOfDayInZone(selectedNow, current.focusedDay.zone),
    }));
  };

  const handleResetClock = () => {
    handleSetAppTime(null);
  };

  const handleBackwardTransition = () => {
    if (nextBackwardTransitionPreset !== null) {
      handleSetAppTime(DateTime.toUtc(nextBackwardTransitionPreset));
    }
  };

  const handleForwardTransition = () => {
    if (nextForwardTransitionPreset !== null) {
      handleSetAppTime(DateTime.toUtc(nextForwardTransitionPreset));
    }
  };

  return (
    <Menu open={isOpen} onOpenChange={setIsOpen}>
      <MenuTrigger
        render={({ children, ...props }) => (
          <Button variant="ghost" size="sm" {...props}>
            <StatusDot state={isLive ? "success" : "warning"} />
            {isLive ? "Clock: live" : "Clock: shifted"}
            {children}
          </Button>
        )}
      />
      <MenuContent side="top">
        <MenuItem onClick={handleResetClock}>Now</MenuItem>
        <MenuSubmenu>
          <MenuSubmenuTrigger>Presets</MenuSubmenuTrigger>
          <MenuSubmenuContent>
            {nextBackwardTransitionPreset == null ? null : (
              <MenuItem onClick={handleBackwardTransition}>
                Clock moves backward — repeated time
              </MenuItem>
            )}
            {nextForwardTransitionPreset == null ? null : (
              <MenuItem onClick={handleForwardTransition}>
                Clock moves forward — skipped time
              </MenuItem>
            )}
          </MenuSubmenuContent>
        </MenuSubmenu>
        <MenuSubmenu>
          <MenuSubmenuTrigger>Date</MenuSubmenuTrigger>
          <MenuSubmenuContent>
            <Calendar
              mode="single"
              required
              selected={DateTime.toDate(appNow)}
              defaultMonth={DateTime.toDate(appNow)}
              timeZone={DateTime.zoneToString(appNow.zone)}
              onSelect={(date) => {
                const { year, month, day } = DateTime.toParts(
                  DateTime.setZone(DateTime.makeUnsafe(date), appNow.zone)
                );

                // Keep the time of day, so the app opens on a realistic moment of that date.
                handleSetAppTime(
                  DateTime.toUtc(
                    DateTime.setParts(appNow, { year, month, day })
                  )
                );
                setIsOpen(false);
              }}
            />
          </MenuSubmenuContent>
        </MenuSubmenu>
      </MenuContent>
    </Menu>
  );
}

/** A development preset 15 minutes after the next matching offset transition. */
function getNextOffsetTransitionPreset(
  now: DateTime.Zoned,
  direction: "forward" | "backward"
): DateTime.Zoned | null {
  if (DateTime.isTimeZoneOffset(now.zone)) {
    return null;
  }

  let day = DateTime.startOf(now, "day");

  for (let index = 0; index < 400; index += 1) {
    const { start, end } = zonedDayBounds(day);
    const beforeDay = DateTime.subtractDuration(start, Duration.millis(1));
    const nextDayStart = DateTime.addDuration(end, Duration.millis(1));

    if (
      DateTime.zonedOffset(beforeDay) !== DateTime.zonedOffset(nextDayStart)
    ) {
      const transition = getOffsetTransitions(beforeDay, nextDayStart).find(
        ({ atUtc, offsetBeforeMillis, offsetAfterMillis }) =>
          DateTime.isGreaterThanOrEqualTo(atUtc, now) &&
          (direction === "forward"
            ? offsetAfterMillis > offsetBeforeMillis
            : offsetAfterMillis < offsetBeforeMillis)
      );

      if (transition) {
        return DateTime.setZone(
          DateTime.addDuration(transition.atUtc, Duration.minutes(15)),
          now.zone
        );
      }
    }

    day = nextDayStart;
  }

  return null;
}

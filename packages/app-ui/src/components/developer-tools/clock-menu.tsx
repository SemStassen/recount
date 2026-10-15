import { useAtom } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { StatusDot } from "@recount/ui/status-dot";
import { DateTime } from "effect";

import { clockOffsetMillisAtom } from "#atoms/clock.ts";
import { calendarSelectionAtom } from "#features/time-tracking/calendar/calendar-state.ts";
import { startOfDayInZone } from "#lib/utils/date-time.ts";

import { getNextOffsetTransitionPreset } from "./clock-presets.ts";

export function ClockMenu() {
  const [offsetMillis, setOffsetMillis] = useAtom(clockOffsetMillisAtom);
  const [{ focusedDay }, setSelection] = useAtom(calendarSelectionAtom);

  const isLive = offsetMillis === 0;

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
    <Menu>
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
        {nextBackwardTransitionPreset === null ? null : (
          <MenuItem onClick={handleBackwardTransition}>
            Clock moves backward — repeated time
          </MenuItem>
        )}
        {nextForwardTransitionPreset === null ? null : (
          <MenuItem onClick={handleForwardTransition}>
            Clock moves forward — skipped time
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}

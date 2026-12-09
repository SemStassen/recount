import { Icons } from "@recount/ui/icons";

import { bindAction, defineAction } from "#action/action.ts";
import type { ActionSubmenu } from "#action/registered-actions.ts";
import { CalendarDayCount, setDeviceSetting } from "#atoms/device-settings.ts";
import { hotkeys } from "#lib/hotkeys.ts";

export const showCalendarDayAction = defineAction({
  id: "calendar-day.show",
  label: "Day view",
  icon: Icons.Calendar,
  hotkey: hotkeys.calendarDayView,
  isAvailable: () => true,
  run: () => setDeviceSetting("calendarDayCount", 1),
});

export const showCalendarWeekAction = defineAction({
  id: "calendar-week.show",
  label: "Week view",
  icon: Icons.Calendar,
  hotkey: hotkeys.calendarWeekView,
  isAvailable: () => true,
  run: () => setDeviceSetting("calendarDayCount", 7),
});

export const setCalendarDayCountAction = defineAction<CalendarDayCount>({
  id: "calendar-day-count.set",
  label: (count) => ({
    short: `${count}`,
    full: `Display ${count} ${count === 1 ? "day" : "days"}`,
  }),
  icon: Icons.Calendar,
  isAvailable: () => true,
  runKey: (count) => `${count}`,
  run: (count) => setDeviceSetting("calendarDayCount", count),
});

export const calendarViewActions = [
  showCalendarDayAction,
  showCalendarWeekAction,
];

export const calendarDayCountSubmenu: ActionSubmenu = {
  id: "calendar-day-count",
  title: "Display number of days",
  icon: Icons.Calendar,
  actions: CalendarDayCount.literals.map((count) =>
    bindAction(setCalendarDayCountAction, count)
  ),
};

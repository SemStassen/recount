import type { DateTime } from "effect";

import type { CalendarInteractionMode } from "./calendar-interaction.ts";

/**
 * The DOM contract between calendar rendering and pointer hit testing. Rendered parts
 * spread the props below; hit testing reads them back only through these helpers.
 */

export type CalendarEntryAction = Exclude<CalendarInteractionMode, "create">;

/** Marks a recorded lane as a drop target for `day`. */
export function calendarDayProps(day: DateTime.Zoned) {
  return { "data-calendar-day": day.epochMilliseconds };
}

/** Marks a draggable entry card or endpoint handle; omit `entryId` for a static card. */
export function calendarEntryProps(
  entryId: string | undefined,
  action: CalendarEntryAction
) {
  return entryId === undefined
    ? {}
    : { "data-calendar-entry": entryId, "data-calendar-action": action };
}

/** Marks the vertical scroller that autoscroll moves and hit testing clamps to. */
export const calendarScrollProps = { "data-calendar-scroll": true };

export function findCalendarScroller(root: ParentNode) {
  return root.querySelector<HTMLElement>("[data-calendar-scroll]");
}

export function findCalendarDays(root: ParentNode) {
  return Array.from(
    root.querySelectorAll<HTMLElement>("[data-calendar-day]"),
    (element) => ({
      element,
      dayMillis: Number(element.dataset.calendarDay),
    })
  );
}

export function closestCalendarDay(target: Element) {
  return target.closest<HTMLElement>("[data-calendar-day]");
}

/** The draggable entry part under `target`, or null when it is not on one. */
export function closestCalendarEntry(target: Element) {
  const element = target.closest<HTMLElement>("[data-calendar-entry]");
  const entryId = element?.dataset.calendarEntry;
  const action = readAction(element?.dataset.calendarAction);

  return entryId === undefined || action === null ? null : { entryId, action };
}

function readAction(action = ""): CalendarEntryAction | null {
  switch (action) {
    case "move":
    case "start":
    case "stop": {
      return action;
    }

    default: {
      return null;
    }
  }
}

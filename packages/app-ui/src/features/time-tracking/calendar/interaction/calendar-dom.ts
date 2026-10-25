import type { DateTime } from "effect";

import type { CalendarProposalMode } from "./calendar-interval-proposal.ts";

/**
 * The DOM contract between calendar rendering and pointer hit testing. Rendered parts
 * spread the props below; hit testing reads them back only through these helpers.
 */

export type CalendarEntryAction = Exclude<CalendarProposalMode, "create">;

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

/** Marks the timeline that keyboard review moves within. */
export const calendarRootProps = { "data-calendar-root": true };

/** Marks a card keyboard review visits; cards are visited in start order across lanes. */
export function calendarItemProps(startMillis: number) {
  return { "data-calendar-item": startMillis };
}

function calendarItems(within: Element) {
  const root = within.closest("[data-calendar-root]") ?? within;

  return [
    ...root.querySelectorAll<HTMLElement>("[data-calendar-item]"),
  ].toSorted(
    (a, b) => Number(a.dataset.calendarItem) - Number(b.dataset.calendarItem)
  );
}

/** Moves focus to the card before or after `from`; false when there is none. */
export function focusAdjacentCalendarItem(from: HTMLElement, step: 1 | -1) {
  const items = calendarItems(from);
  const target = items[items.indexOf(from) + step];

  target?.focus();

  return target !== undefined;
}

/** Focuses the first card starting after `startMillis`, else the last card before it. */
export function focusCalendarItemAfter(within: Element, startMillis: number) {
  const items = calendarItems(within);

  (
    items.find((item) => Number(item.dataset.calendarItem) > startMillis) ??
    items.findLast((item) => Number(item.dataset.calendarItem) < startMillis)
  )?.focus();
}

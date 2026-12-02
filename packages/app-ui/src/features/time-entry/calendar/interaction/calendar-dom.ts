import type { DateTime } from "effect";

import type { CalendarProposalMode } from "./calendar-interval-proposal.ts";

export function calendarDayProps(day: DateTime.Zoned) {
  return { "data-calendar-day": day.epochMilliseconds };
}

/**
 * The DOM contract between calendar rendering and pointer hit testing. Rendered parts
 * spread the props below. Hit testing reads them only through these helpers.
 */

export type CalendarEntryAction = Exclude<CalendarProposalMode, "create">;

/** Marks a draggable entry card or endpoint handle. Omit `entryId` for a static card. */
export function calendarEntryProps(
  entryId: string | undefined,
  action: CalendarEntryAction
) {
  return entryId === undefined
    ? {}
    : { "data-calendar-entry": entryId, "data-calendar-action": action };
}

export const calendarScrollProps = { "data-calendar-scroll": true };

export function findCalendarScroller(root: ParentNode) {
  return root.querySelector<HTMLElement>("[data-calendar-scroll]");
}

export function findCalendarDays(root: ParentNode) {
  return [...root.querySelectorAll<HTMLElement>("[data-calendar-day]")].flatMap(
    (element) => {
      const raw = element.dataset.calendarDay;

      if (raw === undefined || raw === "") {
        return [];
      }

      const dayMillis = Number(raw);

      return Number.isFinite(dayMillis) ? [{ element, dayMillis }] : [];
    }
  );
}

export function closestCalendarDay(target: Element) {
  return target.closest<HTMLElement>("[data-calendar-day]");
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

export function closestCalendarEntry(target: Element) {
  const element = target.closest<HTMLElement>("[data-calendar-entry]");
  const entryId = element?.dataset.calendarEntry;
  const action = readAction(element?.dataset.calendarAction);

  if (entryId === undefined || action === null) {
    return null;
  }

  return { entryId, action };
}

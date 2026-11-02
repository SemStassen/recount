import type { DateTime } from "effect";

import type { makeCalendarScale } from "../layout/calendar-time-scale.ts";
import type { CalendarEntryAction } from "./calendar-dom.ts";
import {
  closestCalendarDay,
  closestCalendarEntry,
  findCalendarDays,
  findCalendarScroller,
} from "./calendar-dom.ts";
import { calendarTimeStepMinutes } from "./calendar-interval-proposal.ts";
import type { CalendarHit } from "./calendar-interval-proposal.ts";
import type { DragPoint } from "./drag/drag-point.ts";

const interactiveSelector = "button, a, input, select, textarea";

/** What a press landed on inside a recorded lane. */
export type CalendarPointerTarget =
  | { readonly kind: "empty" }
  | {
      readonly kind: "entry";
      readonly entryId: string;
      readonly action: CalendarEntryAction;
    };

export function getCalendarPointerTarget(
  target: EventTarget | null,
  root: HTMLElement
): CalendarPointerTarget | null {
  if (!(target instanceof Element)) {
    return null;
  }

  const recorded = closestCalendarDay(target);

  if (recorded == null || !root.contains(recorded)) {
    return null;
  }

  const entry = closestCalendarEntry(target);

  if (entry != null) {
    return { kind: "entry", ...entry };
  }

  // Other controls inside a lane keep their own behavior.
  if (target.closest(interactiveSelector) != null) {
    return null;
  }

  return { kind: "empty" };
}

/** Whether a click landed on the time grid itself rather than on a card or control. */
export function isCalendarBackground(
  target: EventTarget | null,
  root: HTMLElement
) {
  if (
    !(target instanceof Element) ||
    target.closest(interactiveSelector) != null
  ) {
    return false;
  }

  const scroller = findCalendarScroller(root);

  return scroller !== null && scroller.contains(target);
}

export function readCalendarHit(
  root: HTMLElement | null,
  projections: ReadonlyArray<{
    readonly day: DateTime.Zoned;
    readonly scale: ReturnType<typeof makeCalendarScale>;
  }>,
  point: DragPoint
): CalendarHit | null {
  const { clientX } = point;
  const scroller = root == null ? null : findCalendarScroller(root);

  if (root == null || scroller == null) {
    return null;
  }

  // Past the scroller's top or bottom edge, hit its visible boundary, so autoscroll continues.
  // Only a position outside the lanes horizontally is invalid.
  const viewport = scroller.getBoundingClientRect();

  const clientY = Math.max(
    viewport.top,
    Math.min(viewport.bottom, point.clientY)
  );

  for (const { element, dayMillis } of findCalendarDays(root)) {
    const rect = element.getBoundingClientRect();

    if (
      rect.width === 0 ||
      rect.height === 0 ||
      clientX < rect.left ||
      clientX >= rect.right
    ) {
      continue;
    }

    const projection = projections.find(
      ({ day }) => day.epochMilliseconds === dayMillis
    );

    if (projection == null) {
      continue;
    }

    const top = Math.max(
      0,
      Math.min(100, ((clientY - rect.top) / rect.height) * 100)
    );

    const left = ((clientX - rect.left) / rect.width) * 100;
    const instant = projection.scale.getInstantAtPosition(top, left);

    const floor = projection.scale.getInstantAtPosition(
      top,
      left,
      calendarTimeStepMinutes,
      "floor"
    );

    const nearest = projection.scale.getInstantAtPosition(
      top,
      left,
      calendarTimeStepMinutes
    );

    if (instant == null || floor == null || nearest == null) {
      return null;
    }

    return { instant, floor, nearest };
  }

  return null;
}

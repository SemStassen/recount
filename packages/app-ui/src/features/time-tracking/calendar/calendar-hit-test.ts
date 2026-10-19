import type { DateTime } from "effect";

import {
  closestCalendarDay,
  closestCalendarEntry,
  findCalendarDays,
  findCalendarScroller,
} from "./calendar-dom.ts";
import { CALENDAR_TIME_STEP_MINUTES } from "./calendar-interaction.ts";
import type {
  CalendarInteractionHit,
  CalendarInteractionMode,
} from "./calendar-interaction.ts";
import type { createCalendarScale } from "./calendar-time-scale.ts";
import type { DragPoint } from "./drag/drag-point.ts";

export function getCalendarPointerTarget(
  target: EventTarget | null,
  root: HTMLElement
): {
  readonly mode: CalendarInteractionMode;
  readonly entryId: string | undefined;
} | null {
  if (!(target instanceof Element)) {
    return null;
  }

  const recorded = closestCalendarDay(target);

  if (!recorded || !root.contains(recorded)) {
    return null;
  }

  const entry = closestCalendarEntry(target);

  if (entry) {
    return { mode: entry.action, entryId: entry.entryId };
  }

  // Other controls inside a lane keep their own behavior.
  if (target.closest("button, a, input, select, textarea")) {
    return null;
  }

  return { mode: "create", entryId: undefined };
}

export function readCalendarHit(
  root: HTMLElement | null,
  projections: ReadonlyArray<{
    readonly day: DateTime.Zoned;
    readonly scale: ReturnType<typeof createCalendarScale>;
  }>,
  point: DragPoint
): CalendarInteractionHit | null {
  const { clientX } = point;
  const scroller = root ? findCalendarScroller(root) : null;

  if (!root || !scroller) {
    return null;
  }

  // Past the scroller's top or bottom edge, hit its visible boundary so autoscroll keeps
  // running; only leaving the lanes horizontally makes a position invalid.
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

    if (!projection) {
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
      CALENDAR_TIME_STEP_MINUTES,
      "floor"
    );

    const nearest = projection.scale.getInstantAtPosition(
      top,
      left,
      CALENDAR_TIME_STEP_MINUTES
    );

    if (!instant || !floor || !nearest) {
      return null;
    }

    return { instant, floor, nearest };
  }

  return null;
}

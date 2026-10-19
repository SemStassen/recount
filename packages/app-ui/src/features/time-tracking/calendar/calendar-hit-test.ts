import type { DateTime } from "effect";

import { CALENDAR_TIME_STEP_MINUTES } from "./calendar-interaction.ts";
import type {
  CalendarInteractionHit,
  CalendarInteractionMode,
} from "./calendar-interaction.ts";
import type { createCalendarScale } from "./calendar-time-scale.ts";
import type { DragPoint } from "./drag/drag-point.ts";

function readAction(action = ""): CalendarInteractionMode | null {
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

export function getCalendarPointerTarget(
  target: EventTarget | null,
  root: HTMLElement
) {
  if (!(target instanceof Element)) {
    return null;
  }

  const recorded = target.closest("[data-calendar-day]");

  if (!recorded || !root.contains(recorded)) {
    return null;
  }

  const action = target.closest<HTMLElement>("[data-calendar-entry]");

  if (!action && target.closest("button, a, input, select, textarea")) {
    return null;
  }

  const mode = action ? readAction(action.dataset.calendarAction) : "create";

  return mode ? { mode, entryId: action?.dataset.calendarEntry } : null;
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
  const scroller = root?.querySelector<HTMLElement>("[data-calendar-scroll]");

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

  for (const element of root.querySelectorAll<HTMLElement>(
    "[data-calendar-day]"
  )) {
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
      ({ day }) => String(day.epochMilliseconds) === element.dataset.calendarDay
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

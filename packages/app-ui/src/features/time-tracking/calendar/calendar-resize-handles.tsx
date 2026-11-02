import type { TimeEntryId } from "@recount/kernel";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import type { TimeEntryInterval } from "../time-entry-interval.ts";
import { $calendarLayer } from "./calendar-layout.stylex.ts";
import { calendarEntryProps } from "./interaction/calendar-dom.ts";
import { getCalendarResizePieces } from "./interaction/calendar-interval-proposal.ts";
import type { CalendarIntervalLayoutPiece } from "./layout/calendar-interval-layout.ts";

interface CalendarResizeHandlesProps {
  readonly id: TimeEntryId;
  readonly interval: TimeEntryInterval;
  readonly layoutPieces: ReadonlyArray<CalendarIntervalLayoutPiece>;
  readonly onClick?: (() => void) | undefined;
}

/**
 * Siblings of the entry button: no nested controls or artificial continuation endpoints.
 * Resizing works only with a pointer, so the handles stay out of the tab order and the
 * accessibility tree. The entry button stays the keyboard and screen-reader target.
 */
export function CalendarResizeHandles({
  id,
  interval,
  layoutPieces,
  onClick,
}: CalendarResizeHandlesProps) {
  const pieces = getCalendarResizePieces(interval, layoutPieces);

  return (["start", "stop"] as const).map((endpoint) => {
    const piece = pieces[endpoint];

    if (piece == null) {
      return null;
    }

    const height = `min(6px, ${piece.heightPercent / 3}%)`;

    const top =
      endpoint === "start"
        ? `${piece.topPercent}%`
        : `calc(${piece.topPercent + piece.heightPercent}% - ${height})`;

    return (
      <button
        key={endpoint}
        type="button"
        tabIndex={-1}
        aria-hidden
        {...calendarEntryProps(id, endpoint)}
        title={`Drag to change ${endpoint === "start" ? "start" : "end"} time; click to edit`}
        onClick={onClick}
        {...stylex.props(
          styles.root,
          styles.position(top, height, piece.leftPercent, piece.widthPercent)
        )}
      />
    );
  });
}

const styles = stylex.create({
  root: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    cursor: "ns-resize",
    position: "absolute",
    touchAction: "pan-y",
    zIndex: $calendarLayer.resizeHandle,
    marginRight: $spacing[1.5],
  },
  position: (
    top: string,
    height: string,
    leftPercent: number,
    widthPercent: number
  ) => ({
    height,
    left: `${leftPercent}%`,
    right: `calc(100% - ${leftPercent}% - ${widthPercent}%)`,
    top,
  }),
});

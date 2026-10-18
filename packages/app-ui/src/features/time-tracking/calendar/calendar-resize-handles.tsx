import type { TimeEntryId } from "@recount/kernel";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { getCalendarResizePieces } from "./calendar-interaction.ts";
import type { CalendarInteractionInterval } from "./calendar-interaction.ts";
import type { CalendarIntervalLayoutPiece } from "./calendar-interval-layout.ts";

interface CalendarResizeHandlesProps {
  readonly id: TimeEntryId;
  readonly interval: CalendarInteractionInterval;
  readonly layoutPieces: ReadonlyArray<CalendarIntervalLayoutPiece>;
  readonly disabled: boolean;
  readonly onClick?: () => void;
}

/** Siblings of the entry button: no nested controls or artificial continuation endpoints. */
export function CalendarResizeHandles({
  id,
  interval,
  layoutPieces,
  disabled,
  onClick,
}: CalendarResizeHandlesProps) {
  const pieces = getCalendarResizePieces(interval, layoutPieces);

  return (["start", "stop"] as const).map((endpoint) => {
    const piece = pieces[endpoint];

    if (!piece) {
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
        disabled={disabled}
        tabIndex={onClick ? undefined : -1}
        data-calendar-entry={id}
        data-calendar-action={endpoint}
        aria-label={`Change time entry ${endpoint === "start" ? "start" : "end"} time`}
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
    zIndex: 4,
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

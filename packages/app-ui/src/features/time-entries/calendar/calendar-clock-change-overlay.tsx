import { useAtomValue } from "@effect/atom-react";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";

import { formatUtcOffset } from "#lib/utils/date-time-format.ts";

import { calendarScaleAtom } from "./calendar-state.ts";

interface CalendarClockChangeOverlayProps {
  readonly day: DateTime.Zoned;
}

const styles = stylex.create({
  band: {
    insetInline: 0,
    display: "flex",
    pointerEvents: "none",
    position: "absolute",
  },
  position: (topPercent: number, heightPercent: number) => ({
    height: `${heightPercent}%`,
    top: `${topPercent}%`,
  }),
  skipped: {
    backgroundImage: `repeating-linear-gradient(135deg, transparent 0px 6px, ${$color.border} 6px 7px)`,
  },
  occurrence: {
    flex: "1",
    minWidth: 0,
  },
  separator: {
    borderLeftColor: $color.mutedForeground,
    borderLeftStyle: "dashed",
    borderLeftWidth: 1,
  },
  label: {
    padding: $spacing[1],
    color: $color.mutedForeground,
    display: "block",
    fontSize: $fontSize.xs,
  },
});

/** Only the affected day's clock rows change; neighboring columns keep their alignment. */
export function CalendarClockChangeOverlay({
  day,
}: CalendarClockChangeOverlayProps) {
  const scale = useAtomValue(calendarScaleAtom(day));

  return scale.clockChangeBands.map((change) => (
    <div
      key={change.key}
      {...stylex.props(
        styles.band,
        styles.position(change.topPercent, change.heightPercent),
        change.isSkipped && styles.skipped
      )}
    >
      {change.offsets.map((offset, index) => (
        <div
          key={offset}
          {...stylex.props(styles.occurrence, index > 0 && styles.separator)}
        >
          <span {...stylex.props(styles.label)}>{formatUtcOffset(offset)}</span>
        </div>
      ))}
    </div>
  ));
}

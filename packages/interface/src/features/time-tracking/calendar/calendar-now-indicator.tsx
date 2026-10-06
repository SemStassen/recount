import { useAtomValue } from "@effect/atom-react";
import {
  colorVars,
  fontFamilyVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { formatTimeWithMinutes } from "#lib/utils/date-time-format.ts";
import { isSameDayInZone } from "#lib/utils/date-time.ts";

import { CALENDAR_HOURS, getMinuteOfDayInZone } from "./calendar-time-scale.ts";

interface CalendarNowIndicatorProps {
  readonly day: DateTime.Zoned;
}

/** A shared overlay across all lanes in today's column body. */
export function CalendarNowIndicator({ day }: CalendarNowIndicatorProps) {
  const nowUtc = useAtomValue(nowUtcMinuteAtom);

  if (!isSameDayInZone(nowUtc, day, day.zone)) {
    return null;
  }

  const top = `${(getMinuteOfDayInZone(nowUtc, day) / (CALENDAR_HOURS * 60)) * 100}%`;

  return (
    <div {...stylex.props(styles.root, styles.position(top))}>
      <span {...stylex.props(styles.dot)} />
      <span {...stylex.props(styles.label)}>
        {formatTimeWithMinutes(DateTime.setZone(nowUtc, day.zone))}
      </span>
    </div>
  );
}

const styles = stylex.create({
  root: {
    insetInline: 0,
    backgroundColor: colorVars.primary,
    pointerEvents: "none",
    position: "absolute",
    zIndex: 3,
    height: 2,
  },
  position: (top: string) => ({ top }),
  dot: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.primary,
    position: "absolute",
    transform: "translateY(-50%)",
    height: 8,
    left: -4,
    top: "50%",
    width: 8,
  },
  label: {
    color: colorVars.primary,
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.xs,
    position: "absolute",
    transform: "translateY(-50%)",
    whiteSpace: "nowrap",
    right: `calc(100% + ${spacingVars[1.5]} + 1px)`,
    top: "50%",
  },
});

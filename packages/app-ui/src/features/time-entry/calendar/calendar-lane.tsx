import { useAtomValue } from "@effect/atom-react";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import type { ReactNode } from "react";

import { calendarScaleAtom } from "../calendar-state.ts";
import { CalendarClockChangeOverlay } from "./calendar-clock-change-overlay.tsx";

interface CalendarLaneProps {
  readonly children: ReactNode;
  readonly day: DateTime.Zoned;
}

const styles = stylex.create({
  root: {
    display: "flex",
    isolation: "isolate",
    position: "relative",
    borderRightColor: $color.border,
    borderRightStyle: "solid",
    borderRightWidth: {
      default: 1,
      ":last-child": 0,
    },
    minWidth: 0,
  },
  line: {
    insetInline: 0,
    backgroundColor: $color.border,
    pointerEvents: "none",
    position: "absolute",
    height: 1,
  },
  position: (topPercent: number) => ({ top: `${topPercent}%` }),
});

export function CalendarLane({ children, day }: CalendarLaneProps) {
  const scale = useAtomValue(calendarScaleAtom(day));

  return (
    <div {...stylex.props(styles.root)}>
      <CalendarClockChangeOverlay day={day} />
      {scale.ticks.map((tick) => (
        <span
          key={tick.minute}
          {...stylex.props(styles.line, styles.position(tick.topPercent))}
        />
      ))}
      {children}
    </div>
  );
}

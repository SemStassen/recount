import type {
  ChevronProps,
  DayButtonProps,
  DayPickerProps,
} from "@daypicker/react";
import { DayPicker } from "@daypicker/react";
import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps } from "react";
import { useEffect, useRef } from "react";

import { focusStyles } from "../mixins.stylex.ts";
import {
  $color,
  $controlHeight,
  $duration,
  $easing,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";
import { Button } from "./button.tsx";
import { Icons } from "./icons.tsx";

const cellSize = $controlHeight.md;

// DayPicker takes class names per part. Each part gets one static StyleX class set.
const styles = stylex.create({
  root: {
    position: "relative",
    width: "fit-content",
  },
  months: {
    gap: $spacing[4],
    display: "flex",
  },
  month: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  nav: {
    insetInline: 0,
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    position: "absolute",
    height: cellSize,
    top: 0,
  },
  monthCaption: {
    paddingInline: cellSize,
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    height: cellSize,
  },
  captionLabel: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    userSelect: "none",
  },
  monthGrid: {
    borderCollapse: "collapse",
  },
  weekday: {
    padding: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.regular,
    userSelect: "none",
    height: $spacing[6],
    width: cellSize,
  },
  day: {
    padding: 0,
    textAlign: "center",
    height: cellSize,
    width: cellSize,
  },
  hidden: {
    visibility: "hidden",
  },
});

export type CalendarProps = DayPickerProps;

export function Calendar(props: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays
      {...props}
      classNames={{
        root: classNameOf(styles.root),
        months: classNameOf(styles.months),
        month: classNameOf(styles.month),
        nav: classNameOf(styles.nav),
        month_caption: classNameOf(styles.monthCaption),
        caption_label: classNameOf(styles.captionLabel),
        month_grid: classNameOf(styles.monthGrid),
        weekday: classNameOf(styles.weekday),
        day: classNameOf(styles.day),
        hidden: classNameOf(styles.hidden),
      }}
      components={{
        Chevron: CalendarChevron,
        PreviousMonthButton: CalendarNavButton,
        NextMonthButton: CalendarNavButton,
        DayButton: CalendarDayButton,
      }}
    />
  );
}

function classNameOf(style: StyleXStyles) {
  return stylex.props(style).className ?? "";
}

function CalendarChevron({ orientation }: ChevronProps) {
  return orientation === "left" ? (
    <Icons.ChevronLeft size={16} />
  ) : (
    <Icons.ChevronRight size={16} />
  );
}

function CalendarNavButton({
  className: _className,
  style: _style,
  ...props
}: ComponentProps<"button">) {
  return (
    <Button
      {...props}
      disabled={props["aria-disabled"] === true}
      size="icon-sm"
      variant="ghost"
    />
  );
}

const dayButtonStyles = stylex.create({
  base: {
    padding: 0,
    borderRadius: $radius.md,
    borderWidth: 0,
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
    color: $color.foreground,
    cursor: {
      default: "pointer",
      ":disabled": "not-allowed",
    },
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    position: "relative",
    transitionDuration: $duration.fast,
    transitionProperty: "background-color, color",
    transitionTimingFunction: $easing.standard,
    zIndex: {
      default: null,
      ":focus-visible": 1,
    },
    height: cellSize,
    width: cellSize,
  },
  today: {
    color: $color.primary,
    fontWeight: $fontWeight.semibold,
  },
  outside: {
    color: $color.mutedForeground,
  },
  disabled: {
    opacity: 0.5,
  },
  selected: {
    backgroundColor: {
      default: $color.primary,
      ":hover": $color.primaryHover,
    },
    color: $color.primaryForeground,
  },
  rangeMiddle: {
    borderRadius: 0,
    backgroundColor: {
      default: $color.accent,
      ":hover": $color.secondaryHover,
    },
    color: $color.accentForeground,
  },
  rangeStart: {
    borderEndEndRadius: 0,
    borderStartEndRadius: 0,
  },
  rangeEnd: {
    borderEndStartRadius: 0,
    borderStartStartRadius: 0,
  },
});

function CalendarDayButton({
  day: _day,
  modifiers,
  className: _className,
  style: _style,
  ...props
}: DayButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  // DayPicker moves focus with the keyboard by marking the focused day.
  useEffect(() => {
    if (modifiers.focused === true) {
      ref.current?.focus();
    }
  }, [modifiers.focused]);

  return (
    <button
      {...props}
      ref={ref}
      type="button"
      {...stylex.props(
        dayButtonStyles.base,
        focusStyles.ring,
        modifiers.today === true && dayButtonStyles.today,
        modifiers.outside === true && dayButtonStyles.outside,
        modifiers.disabled === true && dayButtonStyles.disabled,
        modifiers.selected === true && dayButtonStyles.selected,
        modifiers.range_middle === true && dayButtonStyles.rangeMiddle,
        modifiers.range_start === true &&
          modifiers.range_end !== true &&
          dayButtonStyles.rangeStart,
        modifiers.range_end === true &&
          modifiers.range_start !== true &&
          dayButtonStyles.rangeEnd
      )}
    />
  );
}

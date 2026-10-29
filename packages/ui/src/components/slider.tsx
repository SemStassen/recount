import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { $boxShadow, $color, $radius, $spacing } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    flexGrow: 1,
  },
  control: {
    alignItems: "center",
    cursor: {
      "[data-disabled]": "not-allowed",
      default: "pointer",
    },
    display: "flex",
    touchAction: "none",
    userSelect: "none",
    height: $spacing[6],
  },
  track: {
    borderRadius: $radius.full,
    backgroundColor: $color.muted,
    position: "relative",
    height: $spacing[1],
    width: "100%",
  },
  indicator: {
    borderRadius: $radius.full,
    backgroundColor: $color.foreground,
  },
  thumb: {
    borderColor: $color.borderStrong,
    borderRadius: $radius.full,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.background,
    boxShadow: $boxShadow.xs,
    outlineColor: {
      default: "transparent",
      ":has(:focus-visible)": $color.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":has(:focus-visible)": 2,
    },
    height: $spacing[4],
    width: $spacing[4],
  },
});

interface SliderProps
  extends
    BaseProps<Omit<SliderPrimitive.Root.Props<number>, "children">>,
    StyleXProps {
  "aria-label": string;
}

/** A single-value slider; the label names its thumb's input. */
export function Slider({
  "aria-label": ariaLabel,
  xstyle,
  ...props
}: SliderProps) {
  return (
    <SliderPrimitive.Root {...props} {...stylex.props(styles.root, xstyle)}>
      <SliderPrimitive.Control {...stylex.props(styles.control)}>
        <SliderPrimitive.Track {...stylex.props(styles.track)}>
          <SliderPrimitive.Indicator {...stylex.props(styles.indicator)} />
          <SliderPrimitive.Thumb
            aria-label={ariaLabel}
            {...stylex.props(styles.thumb)}
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

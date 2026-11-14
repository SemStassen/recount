import { Meter as MeterPrimitive } from "@base-ui/react/meter";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  label: {
    color: $color.foreground,
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  bar: {
    borderRadius: $radius.full,
    overflow: "hidden",
    backgroundColor: $color.muted,
    height: $spacing[1.5],
    width: "100%",
  },
  indicator: {
    backgroundColor: $color.primary,
  },
});

const toneStyles = stylex.create({
  default: {},
  warning: {
    backgroundColor: $color.warning,
  },
  destructive: {
    backgroundColor: $color.destructive,
  },
});

type MeterProps = BaseProps<MeterPrimitive.Root.Props>;

export function Meter(props: MeterProps) {
  return <MeterPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

interface MeterLabelProps
  extends BaseProps<MeterPrimitive.Label.Props>, StyleXProps {}

export function MeterLabel({ xstyle, ...props }: MeterLabelProps) {
  return (
    <MeterPrimitive.Label {...props} {...stylex.props(styles.label, xstyle)} />
  );
}

interface MeterBarProps
  extends BaseProps<Omit<MeterPrimitive.Track.Props, "children">>, StyleXProps {
  tone?: keyof typeof toneStyles;
  indicatorXstyle?: stylex.StyleXStyles;
}

/** The track and its fill; the fill never appears without the track. */
export function MeterBar({
  tone = "default",
  xstyle,
  indicatorXstyle,
  ...props
}: MeterBarProps) {
  return (
    <MeterPrimitive.Track {...props} {...stylex.props(styles.bar, xstyle)}>
      <MeterPrimitive.Indicator
        {...stylex.props(styles.indicator, toneStyles[tone], indicatorXstyle)}
      />
    </MeterPrimitive.Track>
  );
}

type MeterValueProps = BaseProps<MeterPrimitive.Value.Props>;

export function MeterValue(props: MeterValueProps) {
  return <MeterPrimitive.Value {...props} />;
}

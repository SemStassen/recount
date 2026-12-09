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
  track: {
    borderRadius: $radius.full,
    overflow: "hidden",
    backgroundColor: $color.muted,
    height: $spacing[1.5],
    width: "100%",
  },
  indicator: {
    backgroundColor: $color.primary,
  },
  value: {
    fontVariantNumeric: "tabular-nums",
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

interface MeterTrackProps
  extends BaseProps<MeterPrimitive.Track.Props>, StyleXProps {}

export function MeterTrack({ xstyle, ...props }: MeterTrackProps) {
  return (
    <MeterPrimitive.Track {...props} {...stylex.props(styles.track, xstyle)} />
  );
}

interface MeterIndicatorProps
  extends BaseProps<MeterPrimitive.Indicator.Props>, StyleXProps {}

export function MeterIndicator({ xstyle, ...props }: MeterIndicatorProps) {
  return (
    <MeterPrimitive.Indicator
      {...props}
      {...stylex.props(styles.indicator, xstyle)}
    />
  );
}

interface MeterValueProps
  extends BaseProps<MeterPrimitive.Value.Props>, StyleXProps {}

export function MeterValue({ xstyle, ...props }: MeterValueProps) {
  return (
    <MeterPrimitive.Value {...props} {...stylex.props(styles.value, xstyle)} />
  );
}

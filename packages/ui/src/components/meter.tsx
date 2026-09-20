import { Meter as MeterPrimitive } from "@base-ui/react/meter";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: spacingVars[2],
    display: "grid",
    width: "100%",
  },
  label: {
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  track: {
    borderRadius: radiusVars.full,
    overflow: "hidden",
    backgroundColor: colorVars.secondary,
    height: 6,
  },
  indicator: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.primary,
    height: "100%",
  },
  value: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.xs,
  },
});

export function Meter(props: BasePropsWithChildren<MeterPrimitive.Root.Props>) {
  return <MeterPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function MeterLabel(
  props: BasePropsWithChildren<MeterPrimitive.Label.Props>
) {
  return <MeterPrimitive.Label {...props} {...stylex.props(styles.label)} />;
}

export function MeterTrack(
  props: BasePropsWithChildren<MeterPrimitive.Track.Props>
) {
  return <MeterPrimitive.Track {...props} {...stylex.props(styles.track)} />;
}

export function MeterIndicator(
  props: BaseProps<MeterPrimitive.Indicator.Props>
) {
  return (
    <MeterPrimitive.Indicator {...props} {...stylex.props(styles.indicator)} />
  );
}

export function MeterValue(
  props: BasePropsWithChildren<MeterPrimitive.Value.Props>
) {
  return <MeterPrimitive.Value {...props} {...stylex.props(styles.value)} />;
}

export { Meter as MeterPrimitive } from "@base-ui/react/meter";

import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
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
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  track: {
    borderRadius: radiusVars.full,
    overflow: "hidden",
    backgroundColor: colorVars.secondary,
    height: 6,
    width: "100%",
  },
  indicator: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.primary,
    transitionDuration: "180ms",
    transitionProperty: "width",
    height: "100%",
  },
  value: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.xs,
  },
});

export function Progress(
  props: BasePropsWithChildren<ProgressPrimitive.Root.Props>
) {
  return <ProgressPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function ProgressLabel(
  props: BasePropsWithChildren<ProgressPrimitive.Label.Props>
) {
  return <ProgressPrimitive.Label {...props} {...stylex.props(styles.label)} />;
}

export function ProgressTrack(
  props: BasePropsWithChildren<ProgressPrimitive.Track.Props>
) {
  return <ProgressPrimitive.Track {...props} {...stylex.props(styles.track)} />;
}

export function ProgressIndicator(
  props: BaseProps<ProgressPrimitive.Indicator.Props>
) {
  return (
    <ProgressPrimitive.Indicator
      {...props}
      {...stylex.props(styles.indicator)}
    />
  );
}

export function ProgressValue(
  props: BasePropsWithChildren<ProgressPrimitive.Value.Props>
) {
  return <ProgressPrimitive.Value {...props} {...stylex.props(styles.value)} />;
}

export { Progress as ProgressPrimitive } from "@base-ui/react/progress";

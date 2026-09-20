import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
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
  control: {
    alignItems: "center",
    display: "flex",
    minHeight: 20,
    width: "100%",
  },
  track: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.input,
    position: "relative",
    height: 4,
    width: "100%",
  },
  indicator: {
    borderRadius: radiusVars.full,
    backgroundColor: colorVars.primary,
  },
  thumb: {
    borderColor: colorVars.primary,
    borderRadius: radiusVars.full,
    borderStyle: "solid",
    borderWidth: 2,
    backgroundColor: colorVars.background,
    boxShadow: boxShadowVars.sm,
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
    height: 16,
    width: 16,
  },
});

export function Slider(
  props: BasePropsWithChildren<SliderPrimitive.Root.Props>
) {
  return <SliderPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function SliderLabel(
  props: BasePropsWithChildren<SliderPrimitive.Label.Props>
) {
  return <SliderPrimitive.Label {...props} {...stylex.props(styles.label)} />;
}

export function SliderValue(
  props: BasePropsWithChildren<SliderPrimitive.Value.Props>
) {
  return <SliderPrimitive.Value {...props} />;
}

export function SliderControl(
  props: BasePropsWithChildren<SliderPrimitive.Control.Props>
) {
  return (
    <SliderPrimitive.Control {...props} {...stylex.props(styles.control)} />
  );
}

export function SliderTrack(
  props: BasePropsWithChildren<SliderPrimitive.Track.Props>
) {
  return <SliderPrimitive.Track {...props} {...stylex.props(styles.track)} />;
}

export function SliderIndicator(
  props: BaseProps<SliderPrimitive.Indicator.Props>
) {
  return (
    <SliderPrimitive.Indicator {...props} {...stylex.props(styles.indicator)} />
  );
}

export function SliderThumb(props: BaseProps<SliderPrimitive.Thumb.Props>) {
  return <SliderPrimitive.Thumb {...props} {...stylex.props(styles.thumb)} />;
}

export { Slider as SliderPrimitive } from "@base-ui/react/slider";

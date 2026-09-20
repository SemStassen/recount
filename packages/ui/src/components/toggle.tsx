import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  group: {
    padding: spacingVars[0.5],
    borderRadius: radiusVars.md,
    gap: spacingVars[0.5],
    alignItems: "center",
    backgroundColor: colorVars.muted,
    display: "inline-flex",
  },
  toggle: {
    borderRadius: radiusVars.sm,
    borderWidth: 0,
    gap: spacingVars[1.5],
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: {
      "[data-pressed]": colorVars.background,
      default: "transparent",
      ":hover": colorVars.secondaryHover,
    },
    color: {
      "[data-pressed]": colorVars.foreground,
      default: colorVars.mutedForeground,
    },
    display: "inline-flex",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    justifyContent: "center",
    height: controlHeightVars.sm,
  },
});

export function Toggle(props: BasePropsWithChildren<TogglePrimitive.Props>) {
  return <TogglePrimitive {...props} {...stylex.props(styles.toggle)} />;
}

export function ToggleGroup<Value extends string>(
  props: BasePropsWithChildren<ToggleGroupPrimitive.Props<Value>>
) {
  return <ToggleGroupPrimitive {...props} {...stylex.props(styles.group)} />;
}

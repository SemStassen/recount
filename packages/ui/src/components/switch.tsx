import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import { boxShadowVars, colorVars, radiusVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    padding: 2,
    borderRadius: radiusVars.full,
    borderWidth: 0,
    backgroundColor: {
      "[data-checked]": colorVars.primary,
      default: colorVars.input,
    },
    display: "inline-flex",
    flexShrink: 0,
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
    transitionDuration: "120ms",
    transitionProperty: "background-color",
    height: 20,
    width: 36,
  },
  thumb: {
    borderRadius: radiusVars.full,
    backgroundColor: "#ffffff",
    boxShadow: boxShadowVars.sm,
    transitionDuration: "120ms",
    transitionProperty: "translate",
    translate: {
      "[data-checked]": "16px 0",
      default: "0 0",
    },
    height: 16,
    width: 16,
  },
});

export function Switch(props: BaseProps<SwitchPrimitive.Root.Props>) {
  return (
    <SwitchPrimitive.Root {...props} {...stylex.props(styles.root)}>
      <SwitchPrimitive.Thumb {...stylex.props(styles.thumb)} />
    </SwitchPrimitive.Root>
  );
}

export { Switch as SwitchPrimitive } from "@base-ui/react/switch";

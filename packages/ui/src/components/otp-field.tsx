import { OTPField as OTPFieldPrimitive } from "@base-ui/react/otp-field";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: spacingVars[2],
    display: "flex",
  },
  input: {
    borderColor: colorVars.input,
    borderRadius: radiusVars.md,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.background,
    color: colorVars.foreground,
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.semibold,
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: -1,
    outlineStyle: "solid",
    outlineWidth: 2,
    textAlign: "center",
    height: controlHeightVars.xl,
    width: controlHeightVars.xl,
  },
});

export function OTPField(
  props: BasePropsWithChildren<OTPFieldPrimitive.Root.Props>
) {
  return <OTPFieldPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function OTPFieldInput(props: BaseProps<OTPFieldPrimitive.Input.Props>) {
  return <OTPFieldPrimitive.Input {...props} {...stylex.props(styles.input)} />;
}

export { OTPField as OTPFieldPrimitive } from "@base-ui/react/otp-field";

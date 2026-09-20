import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.full,
    borderStyle: "solid",
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    backgroundColor: colorVars.secondary,
    color: colorVars.secondaryForeground,
    display: "inline-flex",
    flexShrink: 0,
    justifyContent: "center",
    height: 32,
    width: 32,
  },
  image: {
    objectFit: "cover",
    height: "100%",
    width: "100%",
  },
  fallback: {
    fontSize: fontSizeVars.xs,
    fontWeight: fontWeightVars.semibold,
  },
});

export function Avatar(
  props: BasePropsWithChildren<AvatarPrimitive.Root.Props>
) {
  return <AvatarPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function AvatarImage(props: BaseProps<AvatarPrimitive.Image.Props>) {
  return <AvatarPrimitive.Image {...props} {...stylex.props(styles.image)} />;
}

export function AvatarFallback(
  props: BasePropsWithChildren<AvatarPrimitive.Fallback.Props>
) {
  return (
    <AvatarPrimitive.Fallback {...props} {...stylex.props(styles.fallback)} />
  );
}

export { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";

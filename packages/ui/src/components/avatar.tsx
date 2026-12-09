import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import {
  $color,
  $fontWeight,
  $radius,
  $fontSize,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    overflow: "hidden",
    alignItems: "center",
    backgroundColor: $color.muted,
    color: $color.mutedForeground,
    display: "inline-flex",
    flexShrink: 0,
    fontWeight: $fontWeight.medium,
    justifyContent: "center",
    // The inherited body line height puts the initials below the center.
    lineHeight: 1,
    userSelect: "none",
  },
});

export const avatarShapeStyles = stylex.create({
  circle: { borderRadius: $radius.full },
  square: { borderRadius: "25%" },
});

const sizeStyles = stylex.create({
  sm: { fontSize: $fontSize.xxs, height: $spacing[5], width: $spacing[5] },
  md: { fontSize: $fontSize.sm, height: $spacing[8], width: $spacing[8] },
  lg: { fontSize: $fontSize.lg, height: $spacing[12], width: $spacing[12] },
});

export interface AvatarProps extends BaseProps<AvatarPrimitive.Root.Props> {
  shape?: keyof typeof avatarShapeStyles;
  size?: keyof typeof sizeStyles;
}

export function Avatar({
  shape = "circle",
  size = "md",
  ...props
}: AvatarProps) {
  return (
    <AvatarPrimitive.Root
      {...props}
      {...stylex.props(styles.root, avatarShapeStyles[shape], sizeStyles[size])}
    />
  );
}

// `contain` insets the whole image, for logos that must not be cropped.
const imageFitStyles = stylex.create({
  cover: { objectFit: "cover", height: "100%", width: "100%" },
  contain: { objectFit: "contain", height: "60%", width: "60%" },
});

interface AvatarImageProps extends BaseProps<AvatarPrimitive.Image.Props> {
  fit?: keyof typeof imageFitStyles;
}

export function AvatarImage({ fit = "cover", ...props }: AvatarImageProps) {
  return (
    <AvatarPrimitive.Image {...props} {...stylex.props(imageFitStyles[fit])} />
  );
}

type AvatarFallbackProps = BaseProps<AvatarPrimitive.Fallback.Props>;

export function AvatarFallback(props: AvatarFallbackProps) {
  return <AvatarPrimitive.Fallback {...props} />;
}

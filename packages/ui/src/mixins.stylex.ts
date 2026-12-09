import * as stylex from "@stylexjs/stylex";

import { $color, $radius } from "./tokens.stylex.ts";

export const a11yStyles = stylex.create({
  visuallyHidden: {
    margin: -1,
    padding: 0,
    borderWidth: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    position: "absolute",
    whiteSpace: "nowrap",
    height: 1,
    width: 1,
  },
});

export const focusStyles = stylex.create({
  ring: {
    outlineColor: {
      default: "transparent",
      ":focus-visible": $color.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":focus-visible": 2,
    },
  },
  insetRing: {
    outlineColor: {
      default: "transparent",
      ":focus-visible": $color.ring,
    },
    outlineOffset: -1,
    outlineStyle: "solid",
    outlineWidth: 2,
  },
  withinRing: {
    outlineColor: {
      default: "transparent",
      ":focus-within": $color.ring,
    },
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":focus-within": 1,
    },
  },
});

export const textStyles = stylex.create({
  lineClamp: (lines: number) => ({
    overflow: "hidden",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: lines,
    display: "-webkit-box",
  }),
  truncate: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

export const surfaceStyles = stylex.create({
  popover: {
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.popover,
    color: $color.popoverForeground,
  },
});

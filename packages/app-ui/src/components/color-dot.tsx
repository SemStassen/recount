import type { StyleXProps } from "@recount/ui/base-props";
import { $color, $radius } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  root: {
    borderRadius: $radius.full,
    flexShrink: 0,
  },
  color: (color: string) => ({
    backgroundColor: color,
  }),
  empty: {
    borderColor: $color.borderStrong,
    borderStyle: "dashed",
    borderWidth: 1,
  },
});

const sizeStyles = stylex.create({
  sm: { height: 8, width: 8 },
  md: { height: 12, width: 12 },
  lg: { height: 24, width: 24 },
});

interface ColorDotProps extends StyleXProps {
  /** Null draws an empty dashed ring, for "none". */
  color: string | null;
  size?: keyof typeof sizeStyles;
}

/** Decorative: show the name beside it. */
export function ColorDot({ color, size = "md", xstyle }: ColorDotProps) {
  return (
    <span
      aria-hidden="true"
      {...stylex.props(
        styles.root,
        color === null ? styles.empty : styles.color(color),
        sizeStyles[size],
        xstyle
      )}
    />
  );
}

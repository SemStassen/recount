import { $color, $radius, $spacing } from "@recount/ui/tokens.stylex";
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
  sm: { height: $spacing[2], width: $spacing[2] },
  md: { height: $spacing[3], width: $spacing[3] },
  lg: { height: $spacing[6], width: $spacing[6] },
});

interface ColorDotProps {
  /** Null draws an empty dashed ring, for "none". */
  color: string | null;
  size?: keyof typeof sizeStyles;
}

/** Decorative: show the name beside it. */
export function ColorDot({ color, size = "md" }: ColorDotProps) {
  return (
    <span
      aria-hidden="true"
      {...stylex.props(
        styles.root,
        color === null ? styles.empty : styles.color(color),
        sizeStyles[size]
      )}
    />
  );
}

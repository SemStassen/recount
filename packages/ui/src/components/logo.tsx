import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { $color } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    flexShrink: 0,
  },
  tile: {
    fill: $color.primary,
  },
  mark: {
    fill: $color.primaryForeground,
  },
});

export interface LogoProps extends BaseProps<
  Omit<React.ComponentProps<"svg">, "children">
> {
  size?: number;
}

// The same drawing as the favicons in packages/app-ui/public and apps/landing/public.
export function Logo({ size = 24, ...props }: LogoProps) {
  return (
    <svg
      aria-hidden={props["aria-label"] === undefined}
      {...props}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      {...stylex.props(styles.root)}
    >
      <rect width="32" height="32" rx="8" {...stylex.props(styles.tile)} />
      <g {...stylex.props(styles.mark)}>
        <rect x="6" y="6" width="6" height="20" rx="2" />
        <path d="M16 6h3a5 5 0 0 1 0 10h-3a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z" />
        <rect x="18" y="18" width="8" height="8" rx="2" />
      </g>
    </svg>
  );
}

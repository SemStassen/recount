import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { $color } from "../tokens.stylex.ts";
import { logoMark } from "./logo-mark.ts";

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

export function Logo({ size = 24, ...props }: LogoProps) {
  return (
    <svg
      aria-hidden={props["aria-label"] === undefined}
      {...props}
      width={size}
      height={size}
      viewBox={`0 0 ${logoMark.size} ${logoMark.size}`}
      {...stylex.props(styles.root)}
    >
      <rect
        width={logoMark.size}
        height={logoMark.size}
        rx={logoMark.tileRadius}
        {...stylex.props(styles.tile)}
      />
      <g {...stylex.props(styles.mark)}>
        {logoMark.blockPaths.map((path) => (
          <path key={path} d={path} />
        ))}
      </g>
    </svg>
  );
}

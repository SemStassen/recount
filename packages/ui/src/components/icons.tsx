import {
  CheckIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ToyBrickIcon,
  XIcon,
} from "@hugeicons/core-free-icons";
import type { HugeiconsIconProps } from "@hugeicons/react";
import { HugeiconsIcon } from "@hugeicons/react";
import * as stylex from "@stylexjs/stylex";

import { iconStyles } from "#/styles.stylex.ts";

type IconProps = Omit<HugeiconsIconProps, "icon" | "style">;

export const Icons = {
  Check: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={CheckIcon}
    />
  ),
  Close: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={XIcon}
    />
  ),
  Logo: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={ToyBrickIcon}
    />
  ),
  Pause: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={PauseIcon}
    />
  ),
  Play: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={PlayIcon}
    />
  ),
  Plus: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={PlusIcon}
    />
  ),
} satisfies Record<string, (props: IconProps) => React.ReactNode>;

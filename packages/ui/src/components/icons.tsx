import {
  CheckIcon,
  PauseIcon,
  Moon01Icon,
  PlayIcon,
  PlusIcon,
  Sun01Icon,
  ToyBrickIcon,
  XIcon,
  ComputerIcon,
} from "@hugeicons/core-free-icons";
import type { HugeiconsIconProps } from "@hugeicons/react";
import { HugeiconsIcon } from "@hugeicons/react";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import { iconStyles } from "../styles.stylex.ts";

type IconProps = BaseProps<Omit<HugeiconsIconProps, "icon">>;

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
  Computer: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={ComputerIcon}
    />
  ),
  Logo: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={ToyBrickIcon}
    />
  ),
  Moon: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={Moon01Icon}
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
  Sun: (props) => (
    <HugeiconsIcon
      {...props}
      {...stylex.props(iconStyles.small)}
      icon={Sun01Icon}
    />
  ),
} satisfies Record<string, (props: IconProps) => React.ReactNode>;

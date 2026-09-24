import {
  ArchiveArrowUpIcon,
  ArchiveArrowDownIcon,
  ArrowDown02Icon,
  ArrowUp02Icon,
  CheckIcon,
  Delete02Icon,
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

import type { BaseProps, StyleXProps } from "#base-props.ts";

export interface IconProps
  extends BaseProps<Omit<HugeiconsIconProps, "icon">>, StyleXProps {
  icon: HugeiconsIconProps["icon"];
}

export function Icon({ icon, size = 14, xstyle, ...props }: IconProps) {
  return (
    <HugeiconsIcon
      {...props}
      icon={icon}
      size={size}
      {...stylex.props(xstyle)}
    />
  );
}

type NamedIconProps = Omit<IconProps, "icon">;

export const Icons = {
  Archive: (props) => <Icon {...props} icon={ArchiveArrowDownIcon} />,
  ArrowDown: (props) => <Icon {...props} icon={ArrowDown02Icon} />,
  ArrowUp: (props) => <Icon {...props} icon={ArrowUp02Icon} />,
  Check: (props) => <Icon {...props} icon={CheckIcon} />,
  Close: (props) => <Icon {...props} icon={XIcon} />,
  Computer: (props) => <Icon {...props} icon={ComputerIcon} />,
  Delete: (props) => <Icon {...props} icon={Delete02Icon} />,
  Logo: (props) => <Icon {...props} icon={ToyBrickIcon} />,
  Moon: (props) => <Icon {...props} icon={Moon01Icon} />,
  Pause: (props) => <Icon {...props} icon={PauseIcon} />,
  Play: (props) => <Icon {...props} icon={PlayIcon} />,
  Plus: (props) => <Icon {...props} icon={PlusIcon} />,
  Sun: (props) => <Icon {...props} icon={Sun01Icon} />,
  Unarchive: (props) => <Icon {...props} icon={ArchiveArrowUpIcon} />,
} satisfies Record<string, (props: NamedIconProps) => React.ReactNode>;

import {
  ArchiveArrowUpIcon,
  ArchiveArrowDownIcon,
  ArrowDown02Icon,
  ArrowUp02Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Calendar03Icon,
  Analytics01Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Clock01Icon,
  CursorMagicSelection01Icon,
  Delete02Icon,
  Download01Icon,
  PencilEdit02Icon,
  EllipsisVerticalIcon,
  Folder01Icon,
  Logout03Icon,
  MinusSignIcon,
  PanelLeftIcon,
  PanelRightIcon,
  Moon01Icon,
  PlusIcon,
  Rotate01Icon,
  Search01Icon,
  Settings01Icon,
  Sun01Icon,
  Tag01Icon,
  UserGroupIcon,
  XIcon,
  ComputerIcon,
  Wallet01Icon,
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
  ArrowLeft: (props) => <Icon {...props} icon={ArrowLeft02Icon} />,
  ArrowRight: (props) => <Icon {...props} icon={ArrowRight02Icon} />,
  Calendar: (props) => <Icon {...props} icon={Calendar03Icon} />,
  Chart: (props) => <Icon {...props} icon={Analytics01Icon} />,
  Check: (props) => <Icon {...props} icon={CheckIcon} />,
  ChevronDown: (props) => <Icon {...props} icon={ChevronDownIcon} />,
  ChevronUp: (props) => <Icon {...props} icon={ChevronUpIcon} />,
  ChevronLeft: (props) => <Icon {...props} icon={ChevronLeftIcon} />,
  ChevronRight: (props) => <Icon {...props} icon={ChevronRightIcon} />,
  Clock: (props) => <Icon {...props} icon={Clock01Icon} />,
  Close: (props) => <Icon {...props} icon={XIcon} />,
  Computer: (props) => <Icon {...props} icon={ComputerIcon} />,
  CursorMagicSelect: (props) => (
    <Icon {...props} icon={CursorMagicSelection01Icon} />
  ),
  Delete: (props) => <Icon {...props} icon={Delete02Icon} />,
  Download: (props) => <Icon {...props} icon={Download01Icon} />,
  DotsVertical: (props) => <Icon {...props} icon={EllipsisVerticalIcon} />,
  Edit: (props) => <Icon {...props} icon={PencilEdit02Icon} />,
  Folder: (props) => <Icon {...props} icon={Folder01Icon} />,
  Logout: (props) => <Icon {...props} icon={Logout03Icon} />,
  Minus: (props) => <Icon {...props} icon={MinusSignIcon} />,
  Moon: (props) => <Icon {...props} icon={Moon01Icon} />,
  PanelLeft: (props) => <Icon {...props} icon={PanelLeftIcon} />,
  PanelRight: (props) => <Icon {...props} icon={PanelRightIcon} />,
  Plus: (props) => <Icon {...props} icon={PlusIcon} />,
  Rotate: (props) => <Icon {...props} icon={Rotate01Icon} />,
  Search: (props) => <Icon {...props} icon={Search01Icon} />,
  Settings: (props) => <Icon {...props} icon={Settings01Icon} />,
  Sun: (props) => <Icon {...props} icon={Sun01Icon} />,
  Tag: (props) => <Icon {...props} icon={Tag01Icon} />,
  Unarchive: (props) => <Icon {...props} icon={ArchiveArrowUpIcon} />,
  UserGroup: (props) => <Icon {...props} icon={UserGroupIcon} />,
  Wallet: (props) => <Icon {...props} icon={Wallet01Icon} />,
} satisfies Record<string, (props: NamedIconProps) => React.ReactNode>;

export type IconComponent = (typeof Icons)[keyof typeof Icons];

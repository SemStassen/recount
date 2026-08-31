import {
  CheckIcon,
  PauseIcon,
  PlayIcon,
  ToyBrickIcon,
} from "@hugeicons/core-free-icons";
import type { HugeiconsIconProps } from "@hugeicons/react";
import { HugeiconsIcon } from "@hugeicons/react";

type IconProps = Omit<HugeiconsIconProps, "icon">;

export const Icons = {
  Check: (props) => <HugeiconsIcon {...props} icon={CheckIcon} />,
  Logo: (props) => <HugeiconsIcon {...props} icon={ToyBrickIcon} />,
  Pause: (props) => <HugeiconsIcon {...props} icon={PauseIcon} />,
  Play: (props) => <HugeiconsIcon {...props} icon={PlayIcon} />,
} satisfies Record<string, (props: IconProps) => React.ReactNode>;

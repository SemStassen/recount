import { ToyBrickIcon } from "@hugeicons/core-free-icons";
import type { HugeiconsIconProps } from "@hugeicons/react";
import { HugeiconsIcon } from "@hugeicons/react";

type IconProps = Omit<HugeiconsIconProps, "icon">;

export const Icons = {
  Logo: (props) => <HugeiconsIcon {...props} icon={ToyBrickIcon} />,
} satisfies Record<string, (props: IconProps) => React.ReactNode>;

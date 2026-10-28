import { Avatar, AvatarFallback, AvatarImage } from "@recount/ui/avatar";
import type { AvatarProps } from "@recount/ui/avatar";

import { env } from "#env.ts";

interface AppAvatarProps extends Pick<AvatarProps, "shape" | "size"> {
  avatarKey: string | null;
  name: string;
}

/** Decorative: show the name beside it. */
export function AppAvatar({ avatarKey, name, ...props }: AppAvatarProps) {
  const initials = name
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <Avatar aria-hidden={true} {...props}>
      {avatarKey != null && (
        <AvatarImage src={`${env.VITE_BACKEND_URL}/${avatarKey}`} alt="" />
      )}
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}

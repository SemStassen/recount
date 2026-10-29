import { Avatar, AvatarFallback, AvatarImage } from "@recount/ui/avatar";
import type { AvatarProps } from "@recount/ui/avatar";

interface AppAvatarProps extends Pick<AvatarProps, "shape" | "size"> {
  imageUrl: string | null;
  name: string;
}

/** Decorative: show the name beside it. */
export function AppAvatar({ imageUrl, name, ...props }: AppAvatarProps) {
  const [first = "", ...rest] = name.trim().split(/\s+/u);
  const last = rest.at(-1) ?? "";
  const initials = `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();

  return (
    <Avatar aria-hidden={true} {...props}>
      {imageUrl != null && <AvatarImage src={imageUrl} alt="" />}
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}

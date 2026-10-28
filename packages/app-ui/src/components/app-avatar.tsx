import type { FileId, WorkspaceId } from "@recount/kernel";
import { Avatar, AvatarFallback, AvatarImage } from "@recount/ui/avatar";
import type { AvatarProps } from "@recount/ui/avatar";

import { env } from "#env.ts";

interface AppAvatarProps extends Pick<AvatarProps, "shape" | "size"> {
  workspaceId: WorkspaceId;
  fileId: FileId | null;
  name: string;
}

/** Decorative: show the name beside it. */
export function AppAvatar({
  workspaceId,
  fileId,
  name,
  ...props
}: AppAvatarProps) {
  const initials = name
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <Avatar aria-hidden={true} {...props}>
      {fileId != null && (
        <AvatarImage
          src={`${env.VITE_UPLOADS_URL}/${workspaceId}/${fileId}`}
          alt=""
        />
      )}
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}

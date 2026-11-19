import type { ProjectView } from "#atoms/project.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-member.ts";

import { AppAvatar } from "./app-avatar.tsx";
import { ColorDot } from "./color-dot.tsx";

export const noProjectOption = {
  value: null,
  label: "No project",
  icon: <ColorDot color={null} />,
};

export function projectOption(project: ProjectView) {
  return {
    label: project.name,
    icon: <ColorDot color={project.color} />,
  };
}

export function memberOption(member: WorkspaceMemberView) {
  return {
    label: member.username,
    icon: <AppAvatar imageUrl={member.avatarUrl} name={member.username} />,
  };
}

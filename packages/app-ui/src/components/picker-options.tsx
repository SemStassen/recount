import type { ProjectView } from "@recount/protocol/rpc/project";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import type { WorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";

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

export function workspaceMemberOption(workspaceMember: WorkspaceMemberView) {
  return {
    label: workspaceMember.username,
    icon: (
      <AppAvatar
        size="sm"
        imageUrl={workspaceMember.avatarUrl}
        name={workspaceMember.username}
      />
    ),
  };
}

export function workspaceOption(workspace: WorkspaceView) {
  return {
    label: workspace.name,
    icon: (
      <AppAvatar
        size="sm"
        shape="square"
        imageUrl={workspace.logoUrl}
        name={workspace.name}
      />
    ),
  };
}

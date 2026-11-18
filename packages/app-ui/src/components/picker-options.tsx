import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import type { ProjectView } from "#atoms/projects.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";

import { AppAvatar } from "./app-avatar.tsx";
import { ColorDot } from "./color-dot.tsx";

const styles = stylex.create({
  // Centres the dot in the width of a member's avatar.
  dot: {
    marginInline: $spacing[1],
  },
});

export const noProjectOption = {
  value: null,
  label: "No project",
  icon: <ColorDot color={null} xstyle={styles.dot} />,
};

export function projectOption(project: ProjectView) {
  return {
    label: project.name,
    icon: <ColorDot color={project.color} xstyle={styles.dot} />,
  };
}

export function memberOption(member: WorkspaceMemberView) {
  return {
    label: member.username,
    icon: <AppAvatar imageUrl={member.avatarUrl} name={member.username} />,
  };
}

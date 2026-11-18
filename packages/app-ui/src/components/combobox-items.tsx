import { $color, $radius, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import type { ProjectView } from "#atoms/projects.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";

import { AppAvatar } from "./app-avatar.tsx";

const styles = stylex.create({
  projectColor: (color: string) => ({
    borderRadius: $radius.full,
    marginInline: $spacing[1],
    backgroundColor: color,
    flexShrink: 0,
    height: 12,
    width: 12,
  }),
  noProject: {
    borderColor: $color.borderStrong,
    borderRadius: $radius.full,
    borderStyle: "dashed",
    borderWidth: 1,
    marginInline: $spacing[1],
    flexShrink: 0,
    height: 12,
    width: 12,
  },
});

export const noProjectComboboxItem = {
  value: null,
  label: "No project",
  icon: <span {...stylex.props(styles.noProject)} />,
};

export function projectComboboxItem<Value>(
  project: Pick<ProjectView, "name" | "color">,
  value: Value
) {
  return {
    value,
    label: project.name,
    icon: <span {...stylex.props(styles.projectColor(project.color))} />,
  };
}

export function memberComboboxItem<Value>(
  member: Pick<WorkspaceMemberView, "username" | "avatarUrl">,
  value: Value
) {
  return {
    value,
    label: member.username,
    icon: <AppAvatar imageUrl={member.avatarUrl} name={member.username} />,
  };
}

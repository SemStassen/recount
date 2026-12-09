import { useAtomValue } from "@effect/atom-react";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { ActionIconButton } from "#action/action-icon-button.tsx";
import { useRegisterSectionItems } from "#action/registered-actions.ts";
import { isProjectPropertiesPanelOpenAtom } from "#atoms/device-settings.ts";
import { AppPanel } from "#components/app-panel.tsx";

import {
  closeProjectPropertiesPanelAction,
  openProjectPropertiesPanelAction,
} from "./project-properties-panel-actions.ts";

const styles = stylex.create({
  scroll: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    paddingBlockEnd: $spacing[4],
    paddingInlineEnd: $spacing[4],
    paddingInlineStart: $spacing[2],
    overflowY: "auto",
    width: 320,
  },
});

export function ProjectPropertiesPanelToggle() {
  const isOpen = useAtomValue(isProjectPropertiesPanelOpenAtom);

  const action = isOpen
    ? closeProjectPropertiesPanelAction
    : openProjectPropertiesPanelAction;

  useRegisterSectionItems("navigation", [action]);

  return (
    <ActionIconButton
      action={action}
      subject={undefined}
      variant="ghost"
      tooltip={{ side: "bottom" }}
    />
  );
}

interface ProjectPropertiesPanelProps {
  readonly children: React.ReactNode;
}

export function ProjectPropertiesPanel({
  children,
}: ProjectPropertiesPanelProps) {
  const isOpen = useAtomValue(isProjectPropertiesPanelOpenAtom);

  return (
    <AppPanel isOpen={isOpen}>
      <div {...stylex.props(styles.scroll)}>{children}</div>
    </AppPanel>
  );
}

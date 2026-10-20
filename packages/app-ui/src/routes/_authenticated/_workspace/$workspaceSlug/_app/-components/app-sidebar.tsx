import {
  $color,
  $fontFamily,
  $fontSize,
  $fontWeight,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarLink,
} from "#components/app-shell/sidebar.tsx";

import { TimerControls } from "./timer-controls.tsx";
import { WorkspaceMenu } from "./workspace-menu.tsx";

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader besideToggle={true}>
        <div {...stylex.props(styles.title)}>Recount</div>
        <div {...stylex.props(styles.version)}>v0.1</div>
      </SidebarHeader>
      <WorkspaceMenu />
      <SidebarContent>
        <SidebarGroup label="Monitor">
          <SidebarLink
            label="Time entries"
            from="/$workspaceSlug"
            to="/$workspaceSlug"
          />
          <SidebarLink
            label="Projects"
            from="/$workspaceSlug"
            to="/$workspaceSlug/projects"
          />
          <SidebarLink
            label="Clients"
            from="/$workspaceSlug"
            to="/$workspaceSlug/clients"
          />
          <SidebarLink
            label="Activities"
            from="/$workspaceSlug"
            to="/$workspaceSlug/activities"
          />
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <TimerControls />
      </SidebarFooter>
    </Sidebar>
  );
}

const styles = stylex.create({
  title: {
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
  },
  version: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});
